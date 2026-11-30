"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { authErrorMessage } from "@/lib/auth/errors";
import type { FormState } from "@/lib/auth/form-state";
import {
  formText,
  safeNextPath,
  validateEmail,
  validateNewPassword,
  validateUsername,
} from "@/lib/auth/validation";
import { siteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the links in auth emails land (#15). The email templates append `?token_hash=...&type=...`
 * to this URL; `src/app/auth/confirm/route.ts` verifies the token and logs the user in.
 * It must match an entry in Supabase's Redirect URLs, or Supabase falls back to the Site URL
 * (the proxy forwards those links to /auth/confirm as well).
 */
const AUTH_CONFIRM_URL = `${siteUrl}/auth/confirm`;

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------

export type SignUpField = "username" | "email" | "password" | "confirmPassword";
export type SignUpState = FormState<SignUpField> & {
  /** Set on success: the address the verification email went to. */
  email?: string;
};

export async function signUp(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const username = formText(formData, "username");
  const email = formText(formData, "email").toLowerCase();
  const password = formText(formData, "password", { trim: false });
  const confirmPassword = formText(formData, "confirmPassword", { trim: false });
  const values = { username, email };

  const fieldErrors: SignUpState["fieldErrors"] = {};
  const usernameError = validateUsername(username);
  if (usernameError) fieldErrors.username = usernameError;
  const emailError = validateEmail(email);
  if (emailError) fieldErrors.email = emailError;
  const passwordError = validateNewPassword(password);
  if (passwordError) fieldErrors.password = passwordError;
  else if (password !== confirmPassword) fieldErrors.confirmPassword = "The passwords don't match.";
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values };

  const supabase = await createClient();

  const availability = await usernameAvailability(supabase, username);
  if (availability === "taken") {
    return { status: "error", fieldErrors: { username: USERNAME_TAKEN }, values };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // The signup trigger (migration 20261130170000) turns this into the profile's username.
    options: { emailRedirectTo: AUTH_CONFIRM_URL, data: { username } },
  });

  if (error) {
    // The trigger failed: almost always someone grabbing the username a moment ago.
    if (error.code === "unexpected_failure" || /database error/i.test(error.message)) {
      if ((await usernameAvailability(supabase, username)) === "taken") {
        return { status: "error", fieldErrors: { username: USERNAME_TAKEN }, values };
      }
    }
    if (error.code === "weak_password") {
      return { status: "error", fieldErrors: { password: authErrorMessage(error) }, values };
    }
    if (error.code === "email_address_invalid") {
      return { status: "error", fieldErrors: { email: authErrorMessage(error) }, values };
    }
    return { status: "error", message: authErrorMessage(error), values };
  }

  // "Confirm email" switched off in Supabase: the user is logged in right away.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/profile/setup?welcome=1");
  }

  // Also the case when the email already has an account: Supabase doesn't say so (to avoid
  // revealing who is registered), and the page tells them to log in or reset their password.
  return { status: "success", email };
}

const USERNAME_TAKEN = "That username is already taken. Try another one.";

/** `profiles.username` is citext, so this match is case-insensitive like the unique index. */
async function usernameAvailability(
  supabase: Awaited<ReturnType<typeof createClient>>,
  username: string,
): Promise<"available" | "taken" | "unknown"> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (error) return "unknown";
  return data ? "taken" : "available";
}

/** Live check for the sign-up form (on blur). Returns an error message, or null when it's free. */
export async function checkUsername(username: string): Promise<string | null> {
  if (typeof username !== "string") return null;
  const value = username.trim();
  const formatError = validateUsername(value);
  if (formatError) return formatError;
  const supabase = await createClient();
  return (await usernameAvailability(supabase, value)) === "taken" ? USERNAME_TAKEN : null;
}

// ---------------------------------------------------------------------------
// Verification email
// ---------------------------------------------------------------------------

export type ResendState = { status: "idle" | "sent" | "error"; message?: string };

/** Sends the sign-up verification email again (from the sign-up and login pages). */
export async function resendVerification(
  _prev: ResendState,
  formData: FormData,
): Promise<ResendState> {
  const email = formText(formData, "email").toLowerCase();
  if (validateEmail(email)) return { status: "error", message: "Enter a valid email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: AUTH_CONFIRM_URL },
  });
  if (error) return { status: "error", message: authErrorMessage(error) };
  return { status: "sent" };
}

// ---------------------------------------------------------------------------
// Log in / log out
// ---------------------------------------------------------------------------

export type LogInField = "email" | "password";
export type LogInState = FormState<LogInField> & {
  /** Set when the account exists but the email isn't verified yet. */
  unverifiedEmail?: string;
};

export async function logIn(_prev: LogInState, formData: FormData): Promise<LogInState> {
  const email = formText(formData, "email").toLowerCase();
  const password = formText(formData, "password", { trim: false });
  const next = safeNextPath(formData.get("next"));
  const values = { email };

  const fieldErrors: LogInState["fieldErrors"] = {};
  const emailError = validateEmail(email);
  if (emailError) fieldErrors.email = emailError;
  if (!password) fieldErrors.password = "Enter your password.";
  if (Object.keys(fieldErrors).length > 0) return { status: "error", fieldErrors, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return { status: "error", message: authErrorMessage(error), values, unverifiedEmail: email };
    }
    return { status: "error", message: authErrorMessage(error), values };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function logOut(): Promise<void> {
  const supabase = await createClient();
  // Local scope: only this browser. Ends the session even if the network call fails.
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

export type ForgotPasswordState = FormState<"email"> & { email?: string };

export async function requestPasswordReset(
  _prev: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const email = formText(formData, "email").toLowerCase();
  const emailError = validateEmail(email);
  if (emailError) return { status: "error", fieldErrors: { email: emailError }, values: { email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: AUTH_CONFIRM_URL,
  });
  // Unknown addresses don't give an error, so the page never reveals who has an account.
  if (error) return { status: "error", message: authErrorMessage(error), values: { email } };
  return { status: "success", email };
}

export type ResetPasswordField = "password" | "confirmPassword";
export type ResetPasswordState = FormState<ResetPasswordField> & {
  /** The reset session is gone (expired, or opened in another browser). */
  expired?: boolean;
};

/** Sets a new password. Needs the session the reset link created (see /auth/confirm). */
export async function updatePassword(
  _prev: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const password = formText(formData, "password", { trim: false });
  const confirmPassword = formText(formData, "confirmPassword", { trim: false });

  const passwordError = validateNewPassword(password);
  if (passwordError) return { status: "error", fieldErrors: { password: passwordError } };
  if (password !== confirmPassword) {
    return { status: "error", fieldErrors: { confirmPassword: "The passwords don't match." } };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { status: "error", expired: true };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "weak_password" || error.code === "same_password") {
      return { status: "error", fieldErrors: { password: authErrorMessage(error) } };
    }
    if (error.code === "session_not_found" || error.code === "session_expired") {
      return { status: "error", expired: true };
    }
    return { status: "error", message: authErrorMessage(error) };
  }

  revalidatePath("/", "layout");
  return { status: "success" };
}
