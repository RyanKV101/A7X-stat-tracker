/**
 * Profile tags (#33): short labels a dev gives a profile ("Founder", "Beta tester"), shown on
 * the profile header. Pure rules, shared by the server actions, the editor and the display; the
 * database checks the same rules again (migration `20261207180000_dev_panel.sql`).
 */

export const PROFILE_TAG_STYLES = ["gold", "crimson", "bone", "outline", "glow"] as const;

export type ProfileTagStyle = (typeof PROFILE_TAG_STYLES)[number];

export type ProfileTag = {
  id: number;
  label: string;
  style: ProfileTagStyle;
  position: number;
};

/** Longest label, in characters (code points, like Postgres `char_length`). */
export const PROFILE_TAG_LABEL_MAX = 24;
/** Most tags one profile can have (positions 0-5 in the database). */
export const PROFILE_TAG_LIMIT = 6;

export const PROFILE_TAG_STYLE_LABELS: Record<ProfileTagStyle, string> = {
  gold: "Gold",
  crimson: "Crimson",
  bone: "Bone",
  outline: "Gold outline",
  glow: "Glowing gold",
};

/**
 * Classes per style. Theme colours only, every text/background pair passes WCAG AA (same pairs as
 * the gold / crimson badges, bone-50 on ink-800, gold-300 on the page background).
 */
export const PROFILE_TAG_STYLE_CLASSES: Record<ProfileTagStyle, string> = {
  gold: "border-gold-700 bg-gold-900 text-gold-300",
  crimson: "border-crimson-800 bg-crimson-900 text-crimson-300",
  bone: "border-ink-500 bg-ink-800 text-bone-50",
  outline: "border-gold-500 bg-transparent text-gold-300",
  glow: "border-gold-400 bg-gold-900 text-gold-200 shadow-glow-gold",
};

export function toProfileTagStyle(value: unknown): ProfileTagStyle | null {
  return PROFILE_TAG_STYLES.includes(value as ProfileTagStyle) ? (value as ProfileTagStyle) : null;
}

/** Trims and collapses whitespace, like `normalize_profile_tag_label` in the database. */
export function normalizeProfileTagLabel(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function profileTagLabelLength(label: string): number {
  return [...label].length;
}

/** Control characters (C0, DEL, C1), like Postgres `[[:cntrl:]]`. */
function hasControlCharacter(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

/** Error message for a (normalized) label, or null when it's fine. */
export function profileTagLabelError(label: string): string | null {
  if (!label) return "Type the text for the tag.";
  if (profileTagLabelLength(label) > PROFILE_TAG_LABEL_MAX) {
    return `Keep it to ${PROFILE_TAG_LABEL_MAX} characters or fewer.`;
  }
  if (hasControlCharacter(label)) return "Use letters, numbers, spaces and punctuation only.";
  return null;
}

/** True when another tag of the profile already has this label (ignoring case). */
export function hasProfileTagLabel(tags: ProfileTag[], label: string, exceptId?: number): boolean {
  const wanted = label.toLowerCase();
  return tags.some((tag) => tag.id !== exceptId && tag.label.toLowerCase() === wanted);
}

/** Tag rows from the database (table or dev_* functions) in display order. */
export function toProfileTags(
  rows: { id: number; label: string; style: string; position: number }[] | null | undefined,
): ProfileTag[] {
  return (rows ?? [])
    .map((row) => ({
      id: row.id,
      label: row.label,
      style: toProfileTagStyle(row.style) ?? "gold",
      position: row.position,
    }))
    .sort((a, b) => a.position - b.position);
}

/** `ids` with the tag `id` moved one place up (-1) or down (+1); unchanged at the ends. */
export function moveProfileTag(ids: number[], id: number, direction: -1 | 1): number[] {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
