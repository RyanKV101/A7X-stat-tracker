"use server";

import { revalidatePath } from "next/cache";

import type { FormState } from "@/lib/auth/form-state";
import { usernameAvailability } from "@/lib/auth/username";
import { formText, USERNAME_TAKEN, validateUsername } from "@/lib/auth/validation";
import {
  isOwnProfileImagePath,
  isProfileImageKind,
  PROFILE_IMAGES_BUCKET,
  type ProfileImageKind,
} from "@/lib/profile/images";
import { profileImageUrl } from "@/lib/profile/profile";
import {
  isStatsVisibility,
  STATS_KINDS,
  type StatsKind,
  type StatsVisibility,
} from "@/lib/profile/stats-visibility";
import {
  normalizeBio,
  normalizeNickname,
  validateBio,
  validateNickname,
} from "@/lib/profile/validation";
import { createClient } from "@/lib/supabase/server";

const NOT_LOGGED_IN = "You're no longer logged in. Log in again and retry.";
const SOMETHING_WENT_WRONG = "Something went wrong while saving. Please try again.";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function currentUserId(supabase: Supabase): Promise<string | null> {
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
}

// ---------------------------------------------------------------------------
// Nickname and bio
// ---------------------------------------------------------------------------

export type ProfileDetailsField = "nickname" | "bio";
export type ProfileDetailsState = FormState<ProfileDetailsField>;

export async function updateProfileDetails(
  _prev: ProfileDetailsState,
  formData: FormData,
): Promise<ProfileDetailsState> {
  const nickname = normalizeNickname(formText(formData, "nickname", { trim: false }));
  const bio = normalizeBio(formText(formData, "bio", { trim: false }));
  const values = { nickname, bio };

  const fieldErrors: ProfileDetailsState["fieldErrors"] = {};
  const nicknameError = validateNickname(nickname);
  if (nicknameError) fieldErrors.nickname = nicknameError;
  const bioError = validateBio(bio);
  if (bioError) fieldErrors.bio = bioError;
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values };

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { status: "error", message: NOT_LOGGED_IN, values };

  const { data, error } = await supabase
    .from("profiles")
    .update({ nickname: nickname || null, bio: bio || null })
    .eq("id", userId)
    .select("id");

  if (error || !data?.length) return { status: "error", message: SOMETHING_WENT_WRONG, values };

  revalidatePath("/", "layout");
  return { status: "success", message: "Your profile is saved.", values };
}

// ---------------------------------------------------------------------------
// Username (#17)
// ---------------------------------------------------------------------------

export type UsernameState = FormState<"username">;

/** Postgres error codes the profiles update can hit. */
const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

export async function updateUsername(
  _prev: UsernameState,
  formData: FormData,
): Promise<UsernameState> {
  const username = formText(formData, "username");
  const values = { username };

  const formatError = validateUsername(username);
  if (formatError) return { status: "error", fieldErrors: { username: formatError }, values };

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { status: "error", message: NOT_LOGGED_IN, values };

  // Own row left out, so changing only the casing (devbat -> DevBat) is allowed.
  const availability = await usernameAvailability(supabase, username, { exceptUserId: userId });
  if (availability === "taken") {
    return { status: "error", fieldErrors: { username: USERNAME_TAKEN }, values };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ username })
    .eq("id", userId)
    .select("username");

  if (error?.code === UNIQUE_VIOLATION) {
    // Someone took it between the check and the update.
    return { status: "error", fieldErrors: { username: USERNAME_TAKEN }, values };
  }
  if (error?.code === CHECK_VIOLATION) {
    const message = "Use only letters, numbers and underscores (no spaces).";
    return { status: "error", fieldErrors: { username: message }, values };
  }
  if (error || !data?.length) return { status: "error", message: SOMETHING_WENT_WRONG, values };

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "Your username is saved.",
    values: { username: data[0].username },
  };
}

/**
 * Live check for the username field (on blur). Like the sign-up check, but the user's own
 * username counts as free. Returns an error message, or null when it's fine.
 */
export async function checkNewUsername(username: string): Promise<string | null> {
  if (typeof username !== "string") return null;
  const value = username.trim();
  const formatError = validateUsername(value);
  if (formatError) return formatError;
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return null;
  const availability = await usernameAvailability(supabase, value, { exceptUserId: userId });
  return availability === "taken" ? USERNAME_TAKEN : null;
}

// ---------------------------------------------------------------------------
// Profile picture and banner
// ---------------------------------------------------------------------------

export type ProfileImageResult =
  { status: "success"; url: string | null } | { status: "error"; message: string };

const PATH_COLUMN = { avatar: "avatar_path", banner: "banner_path" } as const;

/** Best effort: a file that can't be removed only costs a bit of storage. */
async function removeFile(supabase: Supabase, path: string | null | undefined) {
  if (!path) return;
  try {
    await supabase.storage.from(PROFILE_IMAGES_BUCKET).remove([path]);
  } catch {
    // ignore
  }
}

async function currentPath(supabase: Supabase, userId: string, kind: ProfileImageKind) {
  const { data, error } = await supabase
    .from("profiles")
    .select("avatar_path, banner_path")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return { ok: false as const };
  return { ok: true as const, path: data[PATH_COLUMN[kind]] };
}

/**
 * Called after the browser uploaded a cropped image to `profile-images/<user id>/...`
 * (Storage RLS only lets users write their own folder). Points the profile at the new file
 * and removes the previous one.
 */
export async function saveProfileImage(
  kind: ProfileImageKind,
  path: string,
): Promise<ProfileImageResult> {
  if (!isProfileImageKind(kind) || typeof path !== "string") {
    return { status: "error", message: SOMETHING_WENT_WRONG };
  }

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };
  if (!isOwnProfileImagePath(path, userId, kind)) {
    return { status: "error", message: SOMETHING_WENT_WRONG };
  }

  // The upload has to exist, or the profile would point at nothing.
  const fileName = path.slice(userId.length + 1);
  const { data: files, error: listError } = await supabase.storage
    .from(PROFILE_IMAGES_BUCKET)
    .list(userId, { search: fileName, limit: 10 });
  if (listError || !files?.some((file) => file.name === fileName)) {
    return { status: "error", message: "The upload didn't come through. Please try again." };
  }

  const previous = await currentPath(supabase, userId, kind);
  if (!previous.ok) {
    await removeFile(supabase, path);
    return { status: "error", message: SOMETHING_WENT_WRONG };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(kind === "avatar" ? { avatar_path: path } : { banner_path: path })
    .eq("id", userId)
    .select("id");
  if (error || !data?.length) {
    await removeFile(supabase, path);
    return { status: "error", message: SOMETHING_WENT_WRONG };
  }

  if (previous.path !== path) await removeFile(supabase, previous.path);
  revalidatePath("/", "layout");
  return { status: "success", url: profileImageUrl(path) };
}

/** Removes the profile picture or banner (the profile falls back to initials / the default banner). */
export async function removeProfileImage(kind: ProfileImageKind): Promise<ProfileImageResult> {
  if (!isProfileImageKind(kind)) return { status: "error", message: SOMETHING_WENT_WRONG };

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const previous = await currentPath(supabase, userId, kind);
  if (!previous.ok) return { status: "error", message: SOMETHING_WENT_WRONG };

  const { data, error } = await supabase
    .from("profiles")
    .update(kind === "avatar" ? { avatar_path: null } : { banner_path: null })
    .eq("id", userId)
    .select("id");
  if (error || !data?.length) return { status: "error", message: SOMETHING_WENT_WRONG };

  await removeFile(supabase, previous.path);
  revalidatePath("/", "layout");
  return { status: "success", url: null };
}

// ---------------------------------------------------------------------------
// Who can see my stats (#32)
// ---------------------------------------------------------------------------

export type StatsVisibilityState = FormState<StatsKind>;

/**
 * Saves who may see your listening and quiz stats. The database enforces it (`can_view_stats`),
 * so this only stores the choice. Both fields are radio groups; anything else is rejected.
 */
export async function updateStatsVisibility(
  _prev: StatsVisibilityState,
  formData: FormData,
): Promise<StatsVisibilityState> {
  const chosen: Partial<Record<StatsKind, StatsVisibility>> = {};
  const fieldErrors: StatsVisibilityState["fieldErrors"] = {};
  for (const kind of STATS_KINDS) {
    const value = formData.get(kind);
    if (isStatsVisibility(value)) chosen[kind] = value;
    else fieldErrors[kind] = "Choose who can see these stats.";
  }
  const values = { ...chosen };
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values };

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { status: "error", message: NOT_LOGGED_IN, values };

  const { data, error } = await supabase
    .from("profiles")
    .update({ listening_visibility: chosen.listening, quiz_visibility: chosen.quiz })
    .eq("id", userId)
    .select("id");

  if (error || !data?.length) return { status: "error", message: SOMETHING_WENT_WRONG, values };

  // Public profiles (and your own) show or hide the stats right away.
  revalidatePath("/", "layout");
  return { status: "success", message: "Your privacy settings are saved.", values };
}
