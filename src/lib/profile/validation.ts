/**
 * Profile text rules (#16). Pure, so the setup form (browser) and the server action use the
 * same checks. The database has the final say: `profiles.nickname` max 40 and `bio` max 300
 * characters, nickname without control characters, neither may be blank (store null instead).
 */

export const NICKNAME_MAX = 40;
export const BIO_MAX = 300;

/** Characters as Postgres' `char_length` counts them (code points, so an emoji counts as 1). */
export function charCount(value: string): number {
  return [...value].length;
}

/** Trims and collapses whitespace (incl. tabs and line breaks) to single spaces. */
export function normalizeNickname(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Trims, uses `\n` line breaks, turns tabs into spaces and allows at most one empty line. */
export function normalizeBio(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Control characters other than the ones normalizing already handled.
const CONTROL_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/;

/** Expects a normalized value. Returns an error message, or null when it's fine (empty = no nickname). */
export function validateNickname(value: string): string | null {
  if (charCount(value) > NICKNAME_MAX) {
    return `Your nickname can be at most ${NICKNAME_MAX} characters.`;
  }
  if (/[\u0000-\u001F\u007F-\u009F]/.test(value)) {
    return "Your nickname contains characters that can't be used.";
  }
  return null;
}

/** Expects a normalized value. Returns an error message, or null when it's fine (empty = no bio). */
export function validateBio(value: string): string | null {
  if (charCount(value) > BIO_MAX) return `Your bio can be at most ${BIO_MAX} characters.`;
  if (CONTROL_CHARS.test(value)) return "Your bio contains characters that can't be used.";
  return null;
}
