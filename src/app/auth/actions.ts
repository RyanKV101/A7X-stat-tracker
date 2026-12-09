"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { emailAvailability } from "@/lib/auth/email";
import { authErrorMessage } from "@/lib/auth/errors";
import type { FormState } from "@/lib/auth/form-state";
import { AUTH_CONFIRM_URL } from "@/lib/auth/urls";
import {
  EMAIL_TAKEN,
  formText,
  safeNextPath,
  validateEmail,
  validateNewPassword,
  USERNAME_TAKEN,
  validateUsername,
} from "@/lib/auth/validation";
import { usernameAvailability } from "@/lib/auth/username";
import { loadSiteSettings } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------

export type SignUpField = "username" | "email" | "password" | "confirmPassword";
export type SignUpState = FormState<SignUpField> & {
  /** Set on success: the address the verification email went to. */
  email?: string;
  /** The email already belongs to an account: the form offers log in / reset password. */
  emailTaken?: boolean;
};

/** Sign-ups switched off in the dev panel (#36). */
const SIGNUPS_CLOSED = "Sign-ups are closed for now. Please check back later.";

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

  if (!(await loadSiteSettings()).signupsEnabled) {
    return { status: "error", message: SIGNUPS_CLOSED, values };
  }

  const supabase = await createClient();

  const [availability, emailState] = await Promise.all([
    usernameAvailability(supabase, username),
    emailAvailability(email),
  ]);
  if (availability === "taken" || emailState === "taken") {
    return {
      status: "error",
      fieldErrors: {
        ...(availability === "taken" ? { username: USERNAME_TAKEN } : {}),
        ...(emailState === "taken" ? { email: EMAIL_TAKEN } : {}),
      },
      emailTaken: emailState === "taken",
      values,
    };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // The signup trigger (migration 20261130170000) turns this into the profile's username.
    options: { emailRedirectTo: AUTH_CONFIRM_URL, data: { username } },
  });

  if (error) {
    // The trigger failed: almost always someone grabbing the username a moment ago.
    // Since #36 it can also be the sign-up switch, turned off after this page was cached.
    if (error.code === "unexpected_failure" || /database error/i.test(error.message)) {
      if ((await usernameAvailability(supabase, username)) === "taken") {
        return { status: "error", fieldErrors: { username: USERNAME_TAKEN }, values };
      }
      const { data: open } = await supabase.rpc("feature_enabled", { p_feature: "signups" });
      if (open === false) return { status: "error", message: SIGNUPS_CLOSED, values };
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
    redirect("/profile/edit?welcome=1");
  }

  // Backup for when `emailAvailability` couldn't check: for an email of a verified account
  // Supabase returns no error (it hides who is registered) but a fake user without identities.
  // Revealing that the address is registered is Ryan's choice (sign-up says "already taken" for
  // verified and unverified accounts alike).
  if (data.user && data.user.identities?.length === 0) {
    return { status: "error", fieldErrors: { email: EMAIL_TAKEN }, emailTaken: true, values };
  }

  return { status: "success", email };
}

/** Live check for the sign-up form (on blur): null when the email can be used. */
export async function checkEmail(email: string): Promise<string | null> {
  if (typeof email !== "string") return null;
  const value = email.trim().toLowerCase();
  const formatError = validateEmail(value);
  if (formatError) return formatError;
  return (await emailAvailability(value)) === "taken" ? EMAIL_TAKEN : null;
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
  /**
   * Set when the email and password are right but the email isn't verified yet: the form then
   * shows the verification screen. Supabase only says "not confirmed" after the password checked
   * out, so this screen is only reachable with the account's own credentials.
   */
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
