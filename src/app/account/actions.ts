"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { authErrorMessage } from "@/lib/auth/errors";
import type { FormState } from "@/lib/auth/form-state";
import { AUTH_CONFIRM_URL } from "@/lib/auth/urls";
import {
  confirmsUsername,
  formText,
  validateEmail,
  validateNewPassword,
} from "@/lib/auth/validation";
import { TOO_MANY_ATTEMPTS, verifyPassword, WRONG_PASSWORD } from "@/lib/auth/verify-password";
import { PROFILE_IMAGES_BUCKET } from "@/lib/profile/images";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const NOT_LOGGED_IN = "You're no longer logged in. Log in again and retry.";
const SOMETHING_WENT_WRONG = "Something went wrong on our side. Please try again.";
const ENTER_PASSWORD = "Enter your current password.";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The logged-in user from Supabase Auth (not just the JWT), or null. */
async function currentUser(supabase: Supabase) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) return null;
  return { id: data.user.id, email: data.user.email };
}

/** Current-password check shared by the three forms: a field error, or null when it's right. */
async function passwordProblem(
  email: string,
  password: string,
): Promise<{ field?: string; message?: string } | null> {
  const check = await verifyPassword(email, password);
  if (check === "ok") return null;
  if (check === "wrong") return { field: WRONG_PASSWORD };
  return { message: check === "rate-limited" ? TOO_MANY_ATTEMPTS : SOMETHING_WENT_WRONG };
}

// ---------------------------------------------------------------------------
// Change email
// ---------------------------------------------------------------------------

export type ChangeEmailField = "email" | "currentPassword";
export type ChangeEmailState = FormState<ChangeEmailField> & {
  /** Set on success: the new address the confirmation link went to. */
  pendingEmail?: string;
};

/**
 * Starts an email change. Supabase emails a confirmation link (template
 * `supabase/templates/email_change.html`); with "Secure email change" on, the current address
 * gets one too and both have to be clicked. Until then the old address keeps working.
 */
export async function changeEmail(
  _prev: ChangeEmailState,
  formData: FormData,
): Promise<ChangeEmailState> {
  const email = formText(formData, "email").toLowerCase();
  const currentPassword = formText(formData, "currentPassword", { trim: false });
  const values = { email };

  const fieldErrors: ChangeEmailState["fieldErrors"] = {};
  const emailError = validateEmail(email);
  if (emailError) fieldErrors.email = emailError;
  if (!currentPassword) fieldErrors.currentPassword = ENTER_PASSWORD;
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values };

  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return { status: "error", message: NOT_LOGGED_IN, values };

  if (email === user.email.toLowerCase()) {
    return {
      status: "error",
      fieldErrors: { email: "That's already your email address." },
      values,
    };
  }

  const problem = await passwordProblem(user.email, currentPassword);
  if (problem?.field) {
    return { status: "error", fieldErrors: { currentPassword: problem.field }, values };
  }
  if (problem) return { status: "error", message: problem.message, values };

  const { error } = await supabase.auth.updateUser(
    { email },
    { emailRedirectTo: AUTH_CONFIRM_URL },
  );
  if (error) {
    if (error.code === "email_exists" || error.code === "email_address_invalid") {
      return { status: "error", fieldErrors: { email: authErrorMessage(error) }, values };
    }
    return { status: "error", message: authErrorMessage(error), values };
  }

  revalidatePath("/", "layout");
  return { status: "success", pendingEmail: email };
}

// ---------------------------------------------------------------------------
// Change password
// ---------------------------------------------------------------------------

export type ChangePasswordField = "currentPassword" | "password" | "confirmPassword";
export type ChangePasswordState = FormState<ChangePasswordField>;

/** Sets a new password after checking the current one, then logs out the user's other devices. */
export async function changePassword(
  _prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const currentPassword = formText(formData, "currentPassword", { trim: false });
  const password = formText(formData, "password", { trim: false });
  const confirmPassword = formText(formData, "confirmPassword", { trim: false });

  const fieldErrors: ChangePasswordState["fieldErrors"] = {};
  if (!currentPassword) fieldErrors.currentPassword = ENTER_PASSWORD;
  const passwordError = validateNewPassword(password);
  if (passwordError) fieldErrors.password = passwordError;
  else if (currentPassword && password === currentPassword) {
    fieldErrors.password = "Your new password has to be different from your current one.";
  } else if (password !== confirmPassword) {
    fieldErrors.confirmPassword = "The passwords don't match.";
  }
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors };

  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return { status: "error", message: NOT_LOGGED_IN };

  const problem = await passwordProblem(user.email, currentPassword);
  if (problem?.field) return { status: "error", fieldErrors: { currentPassword: problem.field } };
  if (problem) return { status: "error", message: problem.message };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "weak_password" || error.code === "same_password") {
      return { status: "error", fieldErrors: { password: authErrorMessage(error) } };
    }
    return { status: "error", message: authErrorMessage(error) };
  }

  // Anyone else logged in with the old password is logged out; this browser stays logged in.
  await supabase.auth.signOut({ scope: "others" }).catch(() => undefined);

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "Your password is changed. You've been logged out on your other devices.",
  };
}

// ---------------------------------------------------------------------------
// Delete account
// ---------------------------------------------------------------------------

export type DeleteAccountField = "username" | "currentPassword";
export type DeleteAccountState = FormState<DeleteAccountField>;

/**
 * Deletes the account for good, after the user retyped their username and current password.
 *
 * 1. Removes everything in `profile-images/<user id>/` (Storage files don't cascade). If that
 *    fails, nothing else is deleted, so the user can simply retry.
 * 2. Deletes the auth user with the admin API. Every table cascades from `auth.users` ->
 *    `profiles` (quiz attempts, plays, imports, ListenBrainz connection, follows).
 * 3. Clears the session cookies and sends the user to `/account/deleted`.
 */
export async function deleteAccount(
  _prev: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  const username = formText(formData, "username");
  const currentPassword = formText(formData, "currentPassword", { trim: false });
  const values = { username };

  const fieldErrors: DeleteAccountState["fieldErrors"] = {};
  if (!username) fieldErrors.username = "Type your username to confirm.";
  if (!currentPassword) fieldErrors.currentPassword = ENTER_PASSWORD;
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values };

  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return { status: "error", message: NOT_LOGGED_IN, values };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) return { status: "error", message: SOMETHING_WENT_WRONG, values };

  if (!confirmsUsername(username, profile.username)) {
    return {
      status: "error",
      fieldErrors: { username: `That's not your username. Type ${profile.username}.` },
      values,
    };
  }

  const problem = await passwordProblem(user.email, currentPassword);
  if (problem?.field) {
    return { status: "error", fieldErrors: { currentPassword: problem.field }, values };
  }
  if (problem) return { status: "error", message: problem.message, values };

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return { status: "error", message: SOMETHING_WENT_WRONG, values };
  }

  if (!(await removeAllProfileImages(admin, user.id))) {
    return {
      status: "error",
      message: "We couldn't remove your images, so nothing was deleted. Please try again.",
      values,
    };
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    return {
      status: "error",
      message: "We couldn't delete your account. Please try again.",
      values,
    };
  }

  // The user no longer exists, so the logout request may fail; clear the cookies either way.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  const cookieStore = await cookies();
  for (const cookie of cookieStore.getAll()) {
    if (cookie.name.startsWith("sb-")) cookieStore.delete(cookie.name);
  }

  revalidatePath("/", "layout");
  redirect("/account/deleted");
}

/** Empties the user's folder in the profile images bucket. True when it's empty afterwards. */
async function removeAllProfileImages(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<boolean> {
  const bucket = admin.storage.from(PROFILE_IMAGES_BUCKET);
  // Each round removes what `list` returned, so the next round starts from the top again.
  for (let round = 0; round < 20; round++) {
    const { data: files, error } = await bucket.list(userId, { limit: 100 });
    if (error) return false;
    if (!files.length) return true;
    const { error: removeError } = await bucket.remove(
      files.map((file) => `${userId}/${file.name}`),
    );
    if (removeError) return false;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Delete listening data
// ---------------------------------------------------------------------------

export type DeleteListeningDataState =
  { status: "idle" } | { status: "ok" } | { status: "error"; message: string };

/**
 * "Delete my listening data" (#28): everything the stats page is built from, while the account,
 * profile and quiz answers stay. Runs with the user's own session (RLS: own rows only; every
 * table below has an owner delete policy + grant).
 *
 * The ListenBrainz connection goes first, so no sync adds plays afterwards (a sync step that is
 * already running notices the missing row and deletes what it added, see `raced()` in
 * `src/lib/listenbrainz/sync.ts`). Then all plays of every source, the Spotify upload records,
 * the "I've requested my export" date and the unused Last.fm connection table. Stops at the first
 * failure; running it again finishes the job.
 */
export async function deleteListeningData(): Promise<DeleteListeningDataState> {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return { status: "error", message: NOT_LOGGED_IN };

  const steps = [
    () => supabase.from("listenbrainz_connections").delete().eq("user_id", user.id),
    () => supabase.from("plays").delete().eq("user_id", user.id),
    () => supabase.from("listening_imports").delete().eq("user_id", user.id),
    () => supabase.from("spotify_export_requests").delete().eq("user_id", user.id),
    // Last.fm was replaced by ListenBrainz (#22); drop this line when the table is dropped.
    () => supabase.from("lastfm_connections").delete().eq("user_id", user.id),
  ];

  for (const step of steps) {
    const { error } = await step();
    if (error) {
      revalidatePath("/", "layout");
      return {
        status: "error",
        message: "We couldn't delete all of your listening data. Please try again.",
      };
    }
  }

  revalidatePath("/", "layout");
  return { status: "ok" };
}
