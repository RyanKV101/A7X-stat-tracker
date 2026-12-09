import { charCount } from "@/lib/profile/validation";

import { normalizeProfileTagLabel } from "./profile-tags";

/**
 * Pure rules for the #34 moderation tools (special listener titles and suspensions), shared by the
 * forms and the server actions. The database checks the same things again.
 */

// Special listener titles -----------------------------------------------------------------------

/** Max characters of a custom title (code points, like Postgres `char_length`). */
export const TITLE_LABEL_MAX = 32;

/** Same cleanup as tag labels: trimmed, single spaces. Empty = use the tier's own name. */
export function normalizeTitleLabel(value: unknown): string {
  return normalizeProfileTagLabel(value);
}

export function titleLabelError(label: string): string | null {
  if (label === "") return null;
  if (charCount(label) > TITLE_LABEL_MAX) {
    return `Keep the title to ${TITLE_LABEL_MAX} characters or fewer.`;
  }
  // Control characters (tabs, line breaks, ...) are blocked by the database too.
  for (const char of label) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f))
      return "That text can't be used for a title.";
  }
  return null;
}

/** A tier id (#38) from the form, or null. */
export function toTitleTier(value: unknown): number | null {
  const tier = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : value;
  return typeof tier === "number" && Number.isSafeInteger(tier) && tier >= 1 ? tier : null;
}

// Suspensions -----------------------------------------------------------------------------------

export const SUSPENSION_LENGTHS = [
  { value: "1d", label: "1 day", days: 1 },
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "permanent", label: "Until lifted", days: null },
] as const;

export type SuspensionLength = (typeof SUSPENSION_LENGTHS)[number]["value"];

export const SUSPENSION_REASON_MAX = 300;

export function toSuspensionLength(value: unknown): SuspensionLength | null {
  return SUSPENSION_LENGTHS.find((length) => length.value === value)?.value ?? null;
}

/** When a suspension of `length` started at `now` ends, as an ISO string; null = until lifted. */
export function suspensionEnd(length: SuspensionLength, now = Date.now()): string | null {
  const days = SUSPENSION_LENGTHS.find((option) => option.value === length)?.days ?? null;
  return days === null ? null : new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
}

/** Trimmed, whitespace collapsed (like the database does). */
export function normalizeSuspensionReason(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function suspensionReasonError(reason: string): string | null {
  if (reason === "") return "Write down why, so the rest of the team knows.";
  if (charCount(reason) > SUSPENSION_REASON_MAX) {
    return `Keep the reason to ${SUSPENSION_REASON_MAX} characters or fewer.`;
  }
  return null;
}
