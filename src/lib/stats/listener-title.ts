import { formatCount, msToMinutes, type ListeningRange } from "./listening-stats";

/**
 * Listener titles (#26): tiers named after Avenged Sevenfold albums and songs, earned with minutes
 * listened in a range. Every range has its own thresholds, so a month needs far fewer minutes than
 * lifetime for the same title. Minutes include short plays and ListenBrainz estimates (same total
 * as the "Minutes" tile). Pure, so the client can use it too. Names and thresholds are edited in
 * the dev panel since #35; since #38 devs also add and remove tiers (3-15) and pick each tier's
 * emblem colour.
 */

/**
 * Emblem colours (#38), in the order of the default ladder. Same values as the
 * `listener_title_emblem` enum; the styles are in `EMBLEM_STYLES`
 * (src/components/stats/listener-title.tsx). Change all three together.
 */
export const LISTENER_EMBLEMS = [
  "iron",
  "bone",
  "blood",
  "crimson",
  "bronze",
  "gold",
  "hellfire",
  "royal",
] as const;

export type ListenerEmblem = (typeof LISTENER_EMBLEMS)[number];

export const LISTENER_EMBLEM_LABELS: Record<ListenerEmblem, string> = {
  iron: "Iron",
  bone: "Bone",
  blood: "Blood",
  crimson: "Crimson",
  bronze: "Bronze",
  gold: "Gold",
  hellfire: "Hellfire",
  royal: "Royal gold",
};

export function isListenerEmblem(value: unknown): value is ListenerEmblem {
  return typeof value === "string" && (LISTENER_EMBLEMS as readonly string[]).includes(value);
}

/** Fewest and most tiers the ladder can have (#38, same as `dev_save_listener_titles`). */
export const LISTENER_TIERS_MIN = 3;
export const LISTENER_TIERS_MAX = 15;

/**
 * One listener title with its minimum minutes per range. The tiers live in the database
 * (`listener_title_tiers`, edited in the dev panel) and are loaded with `loadListenerTiers()`
 * (`listener-tiers.ts`); these pure helpers take them as an argument, lowest tier first, minutes
 * rising per range.
 */
export type ListenerTierConfig = {
  /** Stable id (#38); special titles point at it. */
  id: number;
  /** Position in the ladder, 1 = lowest. */
  level: number;
  title: string;
  emblem: ListenerEmblem;
  /** Minimum minutes for this tier, per range. */
  thresholds: Record<ListeningRange, number>;
};

/** The tiers of #26, used until the database answers (and as the fallback when it can't). */
export const DEFAULT_LISTENER_TIERS: readonly ListenerTierConfig[] = [
  ["Bat Country Tourist", 5, 15, 30, 60],
  ["Unholy Confessor", 15, 75, 150, 300],
  ["Sidewinder", 45, 250, 500, 1_000],
  ["City of Evil Resident", 120, 750, 1_500, 3_000],
  ["Nightmare Survivor", 300, 1_750, 3_500, 7_500],
  ["Shepherd of Fire", 600, 3_500, 7_000, 15_000],
  ["Deathbat Devotee", 1_000, 6_000, 12_000, 30_000],
  ["Hail to the King", 1_800, 10_000, 20_000, 60_000],
].map(([title, month, halfYear, year, lifetime], index) => ({
  // The migration gave the #26 tiers ids 1-8 and these emblems.
  id: index + 1,
  level: index + 1,
  title: title as string,
  emblem: LISTENER_EMBLEMS[index],
  thresholds: {
    month: month as number,
    "half-year": halfYear as number,
    year: year as number,
    lifetime: lifetime as number,
  },
}));

export type ListenerTier = {
  id: number;
  title: string;
  /** Position in the ladder, 1 = lowest. */
  level: number;
  emblem: ListenerEmblem;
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
  /** Number of tiers in the ladder ("Tier 3 of 9"). */
  tierCount: number;
};

function tierAt(
  tiers: readonly ListenerTierConfig[],
  range: ListeningRange,
  index: number,
): ListenerTier | null {
  const tier = tiers[index];
  if (!tier) return null;
  return {
    id: tier.id,
    title: tier.title,
    level: tier.level,
    emblem: tier.emblem,
    minMinutes: tier.thresholds[range],
  };
}

/** Title for `msPlayed` listened in `range`. */
export function listenerTitle(
  range: ListeningRange,
  msPlayed: number,
  tiers: readonly ListenerTierConfig[] = DEFAULT_LISTENER_TIERS,
): ListenerTitle {
  const minutes = Math.max(0, msToMinutes(Number.isFinite(msPlayed) ? msPlayed : 0));
  let index = -1;
  for (let i = 0; i < tiers.length; i++) {
    if (minutes >= tiers[i].thresholds[range]) index = i;
  }
  const tier = index >= 0 ? tierAt(tiers, range, index) : null;
  const next = tierAt(tiers, range, index + 1);
  const tierCount = tiers.length;
  if (!next) return { range, minutes, tier, next: null, minutesToNext: 0, progress: 1, tierCount };

  const from = tier?.minMinutes ?? 0;
  const span = next.minMinutes - from;
  return {
    range,
    minutes,
    tier,
    next,
    minutesToNext: next.minMinutes - minutes,
    progress: span > 0 ? Math.min(1, Math.max(0, (minutes - from) / span)) : 0,
    tierCount,
  };
}

/** Which tier a special title points at (#34; by id since #38). */
export type SpecialTitleRef = {
  /** The tier's id. */
  tierId: number;
  /** Copy of the tier's level, used when the id isn't among `tiers` (the defaults are showing). */
  level: number;
  /** Custom text, or null for the tier's own name. */
  label: string | null;
};

/**
 * A special title given by the team (#34): the emblem of its tier with `label` as its text, or
 * the tier's own name without one (so renaming a tier in the panel renames these too). Not tied
 * to minutes, so there's no next tier or progress.
 */
export function specialListenerTitle(
  ref: SpecialTitleRef,
  tiers: readonly ListenerTierConfig[] = DEFAULT_LISTENER_TIERS,
): ListenerTitle {
  const byId = tiers.find((tier) => tier.id === ref.tierId);
  const index = Math.min(tiers.length, Math.max(1, Math.round(ref.level) || 1)) - 1;
  const base = byId ?? tiers[index];
  return {
    range: "lifetime",
    minutes: 0,
    tier: {
      id: base.id,
      title: ref.label || base.title,
      level: base.level,
      emblem: base.emblem,
      minMinutes: 0,
    },
    next: null,
    minutesToNext: 0,
    progress: 1,
    tierCount: tiers.length,
  };
}

/** One `listener_title_tiers` row (#35, #38). */
export type ListenerTierRow = {
  id: number;
  level: number;
  name: string;
  emblem: string;
  min_month: number;
  min_half_year: number;
  min_year: number;
  min_lifetime: number;
};

/**
 * Rows from the database -> tiers, or null when they don't make a valid ladder (3-15 tiers,
 * levels 1..n, known emblems, minutes that rise), so a broken table never gives wrong titles.
 */
export function toListenerTiers(rows: readonly ListenerTierRow[]): ListenerTierConfig[] | null {
  if (rows.some((row) => !isListenerEmblem(row.emblem))) return null;
  const tiers = [...rows]
    .sort((a, b) => a.level - b.level)
    .map((row) => ({
      id: row.id,
      level: row.level,
      title: row.name,
      emblem: row.emblem as ListenerEmblem,
      thresholds: {
        month: row.min_month,
        "half-year": row.min_half_year,
        year: row.min_year,
        lifetime: row.min_lifetime,
      },
    }));
  return listenerTiersError(tiers) ? null : tiers;
}

/** Why a ladder can't be used, or null. */
export function listenerTiersError(tiers: readonly ListenerTierConfig[]): string | null {
  if (tiers.length < LISTENER_TIERS_MIN || tiers.length > LISTENER_TIERS_MAX) {
    return `There must be ${LISTENER_TIERS_MIN} to ${LISTENER_TIERS_MAX} tiers.`;
  }
  if (tiers.some((t, i) => t.level !== i + 1)) return "Tier levels must run from 1 without gaps.";
  if (new Set(tiers.map((t) => t.id)).size !== tiers.length) return "Tier ids must be unique.";
  if (tiers.some((t) => !isListenerEmblem(t.emblem))) return "Unknown emblem colour.";
  const ranges = Object.keys(tiers[0].thresholds) as ListeningRange[];
  for (const range of ranges) {
    for (let i = 0; i < tiers.length; i++) {
      const min = tiers[i].thresholds[range];
      if (!Number.isInteger(min) || min < 1)
        return "Every threshold must be a whole number above 0.";
      if (i > 0 && min <= tiers[i - 1].thresholds[range]) {
        return "Thresholds must rise from tier to tier.";
      }
    }
  }
  return null;
}

/** "120 more minutes to Sidewinder", or null at the top tier. */
export function nextTierHint(title: ListenerTitle): string | null {
  if (!title.next) return null;
  const n = title.minutesToNext;
  return `${formatCount(n)} more ${n === 1 ? "minute" : "minutes"} to ${title.next.title}`;
}

const ROMAN: readonly [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

/** Roman numeral for a tier level (I-XV in practice), used on the emblem. */
export function tierNumeral(level: number): string {
  if (!Number.isInteger(level) || level < 1 || level > 3999) return String(level);
  let rest = level;
  let out = "";
  for (const [value, numeral] of ROMAN) {
    while (rest >= value) {
      out += numeral;
      rest -= value;
    }
  }
  return out;
}

/** Badge colour that goes with an emblem (profile header). */
export function emblemBadgeVariant(emblem: ListenerEmblem): "default" | "crimson" | "gold" {
  if (emblem === "bronze" || emblem === "gold" || emblem === "royal") return "gold";
  if (emblem === "blood" || emblem === "crimson" || emblem === "hellfire") return "crimson";
  return "default";
}
