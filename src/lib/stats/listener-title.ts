import { formatCount, msToMinutes, type ListeningRange } from "./listening-stats";

/**
 * Listener titles (#26): eight tiers named after Avenged Sevenfold albums and songs, earned with
 * minutes listened in a range. Every range has its own thresholds, so a month needs far fewer
 * minutes than lifetime for the same title. Minutes include short plays and ListenBrainz
 * estimates (same total as the "Minutes" tile). Pure, so the client can use it too.
 */

export const LISTENER_TIERS = [
  { id: "bat-country-tourist", title: "Bat Country Tourist" },
  { id: "unholy-confessor", title: "Unholy Confessor" },
  { id: "sidewinder", title: "Sidewinder" },
  { id: "city-of-evil-resident", title: "City of Evil Resident" },
  { id: "nightmare-survivor", title: "Nightmare Survivor" },
  { id: "shepherd-of-fire", title: "Shepherd of Fire" },
  { id: "deathbat-devotee", title: "Deathbat Devotee" },
  { id: "hail-to-the-king", title: "Hail to the King" },
] as const;

export type ListenerTierId = (typeof LISTENER_TIERS)[number]["id"];

/** Minimum minutes per tier (same order as `LISTENER_TIERS`), per range. */
export const LISTENER_TITLE_THRESHOLDS: Record<ListeningRange, readonly number[]> = {
  month: [5, 15, 45, 120, 300, 600, 1_000, 1_800],
  "half-year": [15, 75, 250, 750, 1_750, 3_500, 6_000, 10_000],
  year: [30, 150, 500, 1_500, 3_500, 7_000, 12_000, 20_000],
  lifetime: [60, 300, 1_000, 3_000, 7_500, 15_000, 30_000, 60_000],
};

export type ListenerTier = {
  id: ListenerTierId;
  title: string;
  /** 1-8. */
  level: number;
  /** Minutes needed for this tier in the range. */
  minMinutes: number;
};

export type ListenerTitle = {
  range: ListeningRange;
  /** Whole minutes listened in the range (rounded like the "Minutes" tile). */
  minutes: number;
  /** Null below the first threshold ("not earned yet"). */
  tier: ListenerTier | null;
  /** Null at the top tier. */
  next: ListenerTier | null;
  /** Minutes still needed for `next` (0 at the top). */
  minutesToNext: number;
  /** 0-1 progress from the current tier (or 0 minutes) to the next one; 1 at the top. */
  progress: number;
};

export const LISTENER_TIER_COUNT = LISTENER_TIERS.length;

function tierAt(range: ListeningRange, index: number): ListenerTier | null {
  const tier = LISTENER_TIERS[index];
  const min = LISTENER_TITLE_THRESHOLDS[range][index];
  if (!tier || min === undefined) return null;
  return { id: tier.id, title: tier.title, level: index + 1, minMinutes: min };
}

/** Title for `msPlayed` listened in `range`. */
export function listenerTitle(range: ListeningRange, msPlayed: number): ListenerTitle {
  const minutes = Math.max(0, msToMinutes(Number.isFinite(msPlayed) ? msPlayed : 0));
  const thresholds = LISTENER_TITLE_THRESHOLDS[range];
  let index = -1;
  for (let i = 0; i < thresholds.length; i++) {
    if (minutes >= thresholds[i]) index = i;
  }
  const tier = index >= 0 ? tierAt(range, index) : null;
  const next = tierAt(range, index + 1);
  if (!next) return { range, minutes, tier, next: null, minutesToNext: 0, progress: 1 };

  const from = tier?.minMinutes ?? 0;
  const span = next.minMinutes - from;
  return {
    range,
    minutes,
    tier,
    next,
    minutesToNext: next.minMinutes - minutes,
    progress: span > 0 ? Math.min(1, Math.max(0, (minutes - from) / span)) : 0,
  };
}

/**
 * A special title given by the team (#34): the emblem of `tier` (1-8) with `label` as its text, or
 * the tier's own name without one. Not tied to minutes, so there's no next tier or progress.
 */
export function specialListenerTitle(tier: number, label: string | null): ListenerTitle {
  const index = Math.min(LISTENER_TIERS.length, Math.max(1, Math.round(tier))) - 1;
  const base = LISTENER_TIERS[index];
  return {
    range: "lifetime",
    minutes: 0,
    tier: { id: base.id, title: label || base.title, level: index + 1, minMinutes: 0 },
    next: null,
    minutesToNext: 0,
    progress: 1,
  };
}

/** "120 more minutes to Sidewinder", or null at the top tier. */
export function nextTierHint(title: ListenerTitle): string | null {
  if (!title.next) return null;
  const n = title.minutesToNext;
  return `${formatCount(n)} more ${n === 1 ? "minute" : "minutes"} to ${title.next.title}`;
}

/** Roman numeral for a tier level (1-8), used on the badge emblem. */
export function tierNumeral(level: number): string {
  return ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][level - 1] ?? String(level);
}

/** Look of a tier: bone (I-II), crimson (III-IV), gold (V-VI), gold + glow (VII-VIII). */
export type TierStyle = "bone" | "crimson" | "gold" | "royal";

export function tierStyle(level: number): TierStyle {
  if (level >= 7) return "royal";
  if (level >= 5) return "gold";
  if (level >= 3) return "crimson";
  return "bone";
}
