import { isAuthApiError, isAuthWeakPasswordError, type AuthError } from "@supabase/supabase-js";

import { PRIVACY_CONTACT_EMAIL } from "@/lib/privacy";

import { PASSWORD_MIN } from "./validation";

/**
 * Turns a Supabase Auth error into a message for the person filling in the form (#15).
 * Errors we expect (wrong password, rate limits, ...) get a specific message; anything else a
 * generic one, so internals never leak into the UI.
 */
export function authErrorMessage(error: AuthError): string {
  if (isAuthWeakPasswordError(error)) {
    if (error.reasons.includes("pwned")) {
      return "This password showed up in a data breach. Please choose another one.";
    }
    if (error.reasons.includes("length")) {
      return `Your password needs at least ${PASSWORD_MIN} characters.`;
    }
    return "That password is too weak. Use letters and numbers.";
  }

  switch (error.code) {
    case "invalid_credentials":
      return "Email or password is incorrect.";
    case "email_not_confirmed":
      return "Please verify your email address first. Check your inbox for the link.";
    case "email_address_invalid":
      return "That email address can't be used. Try another one.";
    case "email_exists":
      return "That email address is already used by another account.";
    case "reauthentication_needed":
      return "For your security, log out and log in again, then retry.";
    case "email_address_not_authorized":
      return "We can't send email to that address yet. Try another one.";
    case "same_password":
      return "Your new password has to be different from your current one.";
    case "over_email_send_rate_limit":
      return "We've sent too many emails to this address. Please wait a few minutes and try again.";
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a minute and try again.";
    case "signup_disabled":
      return "Signing up is closed at the moment.";
    case "user_banned":
      // Supabase checks the ban before the password, so this can come back for a wrong password
      // too: no end date or reason here (the session check shows those once it knows it's them).
      return `This account is suspended. Questions? Email ${PRIVACY_CONTACT_EMAIL}.`;
    case "otp_expired":
      return "This link has expired or was already used.";
  }

  if (isAuthApiError(error) && error.status === 429) {
    return "Too many attempts. Please wait a minute and try again.";
  }
  return "Something went wrong on our side. Please try again.";
}
