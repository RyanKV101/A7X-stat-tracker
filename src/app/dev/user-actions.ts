"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { AUTH_CONFIRM_URL } from "@/lib/auth/urls";
import { USERNAME_TAKEN, validateUsername } from "@/lib/auth/validation";
import { getStaffRole } from "@/lib/dev/access";
import { devErrorResult, NO_ROLE, SOMETHING_WRONG, type DevActionResult } from "@/lib/dev/errors";
import {
  normalizeSuspensionReason,
  normalizeTitleLabel,
  suspensionEnd,
  suspensionReasonError,
  titleLabelError,
  toSuspensionLength,
  toTitleTier,
} from "@/lib/dev/moderation";
import { hasDevPowers } from "@/lib/dev/roles";
import { getDevUserDetails, PLAY_SOURCE_LABELS, type PlaySource } from "@/lib/dev/user-details";
import { syncListenBrainzStep } from "@/lib/listenbrainz/sync";
import { PROFILE_IMAGES_BUCKET } from "@/lib/profile/images";
import { isProfileId } from "@/lib/profile/profile";
import { removeAllProfileImages } from "@/lib/profile/remove-images";
import {
  normalizeBio,
  normalizeNickname,
  validateBio,
  validateNickname,
} from "@/lib/profile/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { revalidateListeningPages } from "@/lib/stats/revalidate";

/*
 * Actions of the user page in the dev panel (#34). Each one checks the role first (fail early with
 * a clear message), checks the input, then calls a dev_* database function, which checks the role
 * again, makes the change and writes the audit row in one transaction. Actions that need the
 * Supabase admin API or ListenBrainz (resend verification, delete account, sync) run that part
 * here with the secret-key client, after the database has checked the role, and log through
 * `dev_log_action`.
 *
 * Moderation, tags and special titles: every staff role. The rest: owner and devs.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;
type RpcError = { code?: string; message?: string };

async function staffOnly(): Promise<boolean> {
  return (await getStaffRole()) !== null;
}
async function devsOnly(): Promise<boolean> {
  return hasDevPowers(await getStaffRole());
}

/** Runs `call`; a database error becomes a message, anything thrown becomes SOMETHING_WRONG. */
async function attempt(
  call: (supabase: Supabase) => Promise<DevActionResult | RpcError>,
  errorOptions?: Parameters<typeof devErrorResult>[1],
): Promise<DevActionResult> {
  try {
    const supabase = await createClient();
    const result = await call(supabase);
    if ("status" in result) return result;
    return devErrorResult(result, errorOptions);
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

/** Public pages that show profile data: header avatars, /profile, /u/<username>, fan lists. */
function revalidateProfiles() {
  revalidatePath("/", "layout");
}

// Profile moderation (all staff) ---------------------------------------------------------------

export type ModerateProfileInput = { username: string; nickname: string; bio: string };

/** Username, nickname and bio of someone else's profile (moderation). */
export async function moderateProfile(
  userId: string,
  input: ModerateProfileInput,
): Promise<DevActionResult> {
  if (!(await staffOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;

  const username = typeof input?.username === "string" ? input.username.trim() : "";
  const nickname = normalizeNickname(typeof input?.nickname === "string" ? input.nickname : "");
  const bio = normalizeBio(typeof input?.bio === "string" ? input.bio : "");
  const fieldError = (field: string, message: string | null): DevActionResult | null =>
    message ? { status: "error", field, message: message.replace(/^Your /, "The ") } : null;
  const invalid =
    fieldError("username", validateUsername(username)) ??
    fieldError("nickname", validateNickname(nickname)) ??
    fieldError("bio", validateBio(bio));
  if (invalid) return invalid;

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_update_profile", {
        p_user_id: userId,
        p_username: username,
        p_nickname: nickname || null,
        p_bio: bio || null,
      });
      if (error) return error;
      if (!data) return { status: "ok", message: "Nothing changed." };
      revalidateProfiles();
      return { status: "ok", message: "Profile saved." };
    },
    {
      fields: { "23505": "username" },
      overrides: {
        "23505": USERNAME_TAKEN,
        "23514": "One of the fields contains text that can't be used.",
      },
    },
  );
}

/** Removes the profile picture (`avatar`) or banner: the database clears it, then the file goes. */
export async function removeProfileImage(
  userId: string,
  kind: "avatar" | "banner",
): Promise<DevActionResult> {
  if (!(await staffOnly())) return NO_ROLE;
  if (!isProfileId(userId) || (kind !== "avatar" && kind !== "banner")) return SOMETHING_WRONG;

  return attempt(async (supabase) => {
    const { data: path, error } = await supabase.rpc("dev_remove_profile_image", {
      p_user_id: userId,
      p_kind: kind,
    });
    if (error) return error;
    // The profile no longer points at it; remove the file too (best effort: an orphan in the
    // user's own folder is harmless and goes when the account is deleted).
    try {
      await createAdminClient().storage.from(PROFILE_IMAGES_BUCKET).remove([path]);
    } catch {
      // Ignored, see above.
    }
    revalidateProfiles();
    return {
      status: "ok",
      message: kind === "avatar" ? "Profile picture removed." : "Banner removed.",
    };
  });
}

// Special listener title (all staff) -----------------------------------------------------------

export async function setSpecialTitle(
  userId: string,
  rawTier: string,
  rawLabel: string,
): Promise<DevActionResult> {
  if (!(await staffOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  const tier = toTitleTier(rawTier);
  if (!tier) return { status: "error", field: "tier", message: "Pick one of the tiers." };
  const label = normalizeTitleLabel(rawLabel);
  const labelError = titleLabelError(label);
  if (labelError) return { status: "error", field: "label", message: labelError };

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_set_special_title", {
        p_user_id: userId,
        p_tier_id: tier,
        p_label: label || null,
      });
      if (error) return error;
      revalidateProfiles();
      return { status: "ok", message: data ? "Special title saved." : "Nothing changed." };
    },
    {
      fields: { "23514": "label" },
      overrides: { "23514": "That text can't be used for a title." },
    },
  );
}

export async function clearSpecialTitle(userId: string): Promise<DevActionResult> {
  if (!(await staffOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  return attempt(async (supabase) => {
    const { error } = await supabase.rpc("dev_clear_listener_title", { p_user_id: userId });
    if (error) return error;
    revalidateProfiles();
    return { status: "ok", message: "Special title removed. They show their earned title again." };
  });
}

// Account (owner + devs) -----------------------------------------------------------------------

export async function suspendUser(
  userId: string,
  rawLength: string,
  rawReason: string,
): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  const length = toSuspensionLength(rawLength);
  if (!length) return { status: "error", field: "length", message: "Pick how long." };
  const reason = normalizeSuspensionReason(rawReason);
  const reasonError = suspensionReasonError(reason);
  if (reasonError) return { status: "error", field: "reason", message: reasonError };

  return attempt(
    async (supabase) => {
      const { error } = await supabase.rpc("dev_suspend_user", {
        p_user_id: userId,
        p_until: suspensionEnd(length),
        p_reason: reason,
      });
      if (error) return error;
      revalidateProfiles();
      return {
        status: "ok",
        message:
          "Suspended. They're logged out and their profile is hidden. An open page of theirs can keep working for up to an hour.",
      };
    },
    { fields: { invalid_reason: "reason" } },
  );
}

export async function liftSuspension(userId: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  return attempt(async (supabase) => {
    const { error } = await supabase.rpc("dev_lift_suspension", { p_user_id: userId });
    if (error) return error;
    revalidateProfiles();
    return { status: "ok", message: "Suspension lifted. They can log in again." };
  });
}

export async function signOutEverywhere(userId: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  return attempt(async (supabase) => {
    const { data, error } = await supabase.rpc("dev_sign_out_everywhere", { p_user_id: userId });
    if (error) return error;
    return {
      status: "ok",
      message:
        data === 0
          ? "They had no active sessions."
          : `Logged out of ${data} ${data === 1 ? "session" : "sessions"}. An open page can keep working for up to an hour.`,
    };
  });
}

/** Sends the sign-up confirmation email again (only for unverified accounts). */
export async function resendVerificationEmail(userId: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;

  const result = await getDevUserDetails(userId);
  if (result.status === "not-found")
    return devErrorResult({ code: "P0002", message: "user_not_found" });
  if (result.status === "error") return SOMETHING_WRONG;
  const { email, emailConfirmedAt } = result.details;
  if (emailConfirmedAt) return { status: "error", message: "This email is already verified." };
  if (!email) return { status: "error", message: "This account has no email address." };

  return attempt(async (supabase) => {
    const { error: sendError } = await createAdminClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: AUTH_CONFIRM_URL },
    });
    if (sendError) {
      return {
        status: "error",
        message:
          sendError.code === "over_email_send_rate_limit" || sendError.status === 429
            ? "Too many emails were sent to this address. Try again later."
            : "The email couldn't be sent. Try again in a moment.",
      };
    }
    const { error } = await supabase.rpc("dev_log_action", {
      p_action: "account.resend_verification",
      p_target_user: userId,
      p_details: { email },
    });
    if (error) return error;
    return { status: "ok", message: `Verification email sent to ${email}.` };
  });
}

/**
 * Deletes the account for good. The database checks the role, the target (not yourself, not
 * staff) and the typed username, and logs the delete first (afterwards the id is gone). Then the
 * same steps as a user deleting their own account (#18): profile images, then the auth user, which
 * cascades to everything else.
 */
export async function deleteUserAccount(userId: string, confirm: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;

  return attempt(
    async (supabase) => {
      const { error } = await supabase.rpc("dev_prepare_account_delete", {
        p_user_id: userId,
        p_confirm: typeof confirm === "string" ? confirm : "",
      });
      if (error) return error;

      const admin = createAdminClient();
      const failed = async (step: string): Promise<DevActionResult> => {
        await supabase.rpc("dev_log_action", {
          p_action: "account.delete_failed",
          p_target_user: userId,
          p_details: { step },
        });
        return {
          status: "error",
          message: "The account couldn't be deleted completely. Try again in a moment.",
        };
      };
      if (!(await removeAllProfileImages(admin, userId))) return failed("profile_images");
      const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
      if (deleteError) return failed("auth_user");

      revalidateProfiles();
      return { status: "ok", message: "Account deleted." };
    },
    {
      fields: { confirm_mismatch: "confirm" },
      overrides: { confirm_mismatch: "Type their username exactly to confirm." },
    },
  );
}

/** Frees the username of an unverified sign-up (it becomes fan_<12 hex>). */
export async function releaseUsername(userId: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  return attempt(async (supabase) => {
    const { data, error } = await supabase.rpc("dev_release_username", { p_user_id: userId });
    if (error) return error;
    return { status: "ok", message: `Username freed. This sign-up is now @${data}.` };
  });
}

// Listening data (owner + devs) ----------------------------------------------------------------

export async function fixListenBrainz(
  userId: string,
  action: "reset_run" | "clear_error",
): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId) || (action !== "reset_run" && action !== "clear_error")) {
    return SOMETHING_WRONG;
  }
  return attempt(async (supabase) => {
    const { error } = await supabase.rpc("dev_fix_listenbrainz", {
      p_user_id: userId,
      p_action: action,
    });
    if (error) return error;
    return {
      status: "ok",
      message:
        action === "reset_run"
          ? "Sync reset. The next sync starts a fresh run."
          : "Error cleared. The daily sync will try this user again.",
    };
  });
}

/** How long one "Sync now" may keep syncing before it reports back. */
const SYNC_BUDGET_MS = 20_000;

/** Runs the ListenBrainz sync for this user now (like the daily cron, with a 20 s budget). */
export async function syncListenBrainzNow(userId: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;

  return attempt(async (supabase) => {
    // Checks the role in the database before using the secret key, and that they're connected.
    const details = await getDevUserDetails(userId);
    if (details.status === "not-found") return { code: "P0002", message: "user_not_found" };
    if (details.status === "error") return SOMETHING_WRONG;
    if (!details.details.listenBrainz) return { code: "P0002", message: "not_connected" };

    const admin = createAdminClient();
    const deadline = Date.now() + SYNC_BUDGET_MS;
    let added = 0;
    let outcome: string;
    for (;;) {
      const step = await syncListenBrainzStep(admin, userId, { deadline, maxPages: 20 });
      if (step.status !== "not-connected") added += step.added;
      if (step.status === "more" && Date.now() < deadline) continue;
      outcome = step.status === "error" ? `error:${step.reason}` : step.status;
      break;
    }

    await supabase.rpc("dev_log_action", {
      p_action: "listenbrainz.sync",
      p_target_user: userId,
      p_details: { result: outcome, added },
    });
    if (added > 0) revalidateListeningPages();

    const plays = `${added.toLocaleString("en-US")} new ${added === 1 ? "play" : "plays"}`;
    switch (outcome) {
      case "done":
        return { status: "ok", message: `Up to date. ${plays}.` };
      case "more":
        return { status: "ok", message: `Still going: ${plays} so far. Run it again to continue.` };
      case "waiting":
        return {
          status: "ok",
          message: `ListenBrainz is still preparing their export. ${plays}. Try again in a few minutes.`,
        };
      case "not-connected":
        return devErrorResult({ code: "P0002", message: "not_connected" });
      case "error:token":
        return {
          status: "error",
          message: `Their ListenBrainz token doesn't work anymore; they have to connect again. ${plays}.`,
        };
      default:
        return {
          status: "error",
          message: `ListenBrainz couldn't be reached or the sync failed. ${plays}. Try again later.`,
        };
    }
  });
}

/** Deletes a user's plays of one source; `redo` (ListenBrainz only) imports them again later. */
export async function deletePlays(
  userId: string,
  source: PlaySource,
  redo: boolean,
): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isProfileId(userId) || !(source in PLAY_SOURCE_LABELS)) return SOMETHING_WRONG;

  return attempt(async (supabase) => {
    const { data, error } = await supabase.rpc("dev_delete_plays", {
      p_user_id: userId,
      p_source: source,
      p_redo: redo === true,
    });
    if (error) return error;
    revalidateListeningPages();
    revalidatePath("/u/[username]", "page");
    const plays = `${data.toLocaleString("en-US")} ${data === 1 ? "play" : "plays"}`;
    return {
      status: "ok",
      message: redo
        ? `Deleted ${plays}. The next sync imports their whole ListenBrainz history again.`
        : source === "spotify_file"
          ? `Deleted ${plays} and the upload history. They can upload their file again.`
          : `Deleted ${plays}.`,
    };
  });
}
