/**
 * Account form rules (#15). Pure, so the forms (browser) and the server actions use the same
 * checks. The database has the final say on usernames (format check + case-insensitive unique on
 * `profiles.username`); keep USERNAME_PATTERN in sync with that check.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

/** Supabase hashes with bcrypt, which ignores everything after 72 bytes. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const USERNAME_HINT = `${USERNAME_MIN}-${USERNAME_MAX} characters: letters, numbers and underscores.`;
export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters, with at least one letter and one number.`;

export const USERNAME_TAKEN = "That username is already taken. Try another one.";
/** Sign-up: the email belongs to an account already (verified or still waiting for verification). */
export const EMAIL_TAKEN = "That email is already taken.";

/** Returns an error message, or null when the value is fine. */
export function validateUsername(value: string): string | null {
  if (!value) return "Pick a username.";
  if (value.length < USERNAME_MIN)
    return `Your username needs at least ${USERNAME_MIN} characters.`;
  if (value.length > USERNAME_MAX)
    return `Your username can be at most ${USERNAME_MAX} characters.`;
  if (!USERNAME_PATTERN.test(value)) {
    return "Use only letters, numbers and underscores (no spaces).";
  }
  return null;
}

export function validateEmail(value: string): string | null {
  if (!value) return "Enter your email address.";
  // Deliberately loose: Supabase does the real check and sending the email proves it works.
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return "That doesn't look like an email address.";
  }
  return null;
}

export function validateNewPassword(value: string): string | null {
  if (!value) return "Choose a password.";
  if (value.length < PASSWORD_MIN)
    return `Your password needs at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(value).length > PASSWORD_MAX) {
    return `Your password is too long (max ${PASSWORD_MAX} characters).`;
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return "Use at least one letter and one number.";
  }
  return null;
}

/**
 * Whether the username typed in the delete-account dialog (#18) matches the account's username.
 * Case-insensitive, like usernames themselves.
 */
export function confirmsUsername(typed: string, username: string): boolean {
  return typed.trim().toLowerCase() === username.toLowerCase();
}

/** Reads a text field from a submitted form; trims everything except passwords. */
export function formText(formData: FormData, name: string, { trim = true } = {}): string {
  const value = formData.get(name);
  if (typeof value !== "string") return "";
  return trim ? value.trim() : value;
}

/**
 * A `?next=` value that's safe to redirect to after logging in: only paths on this site.
 * Rejects absolute URLs, protocol-relative `//host` and `/\host`, and the auth pages themselves.
 */
export function safeNextPath(value: unknown, fallback = "/profile"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  const path = value.split(/[?#]/)[0];
  if (AUTH_PAGES.some((page) => path === page || path.startsWith(`${page}/`))) return fallback;
  return value;
}

const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password", "/auth"];
