import { formatCount, msToMinutes, type ListeningRange } from "./listening-stats";

/**
 * Listener titles (#26): eight tiers named after Avenged Sevenfold albums and songs, earned with
 * minutes listened in a range. Every range has its own thresholds, so a month needs far fewer
 * minutes than lifetime for the same title. Minutes include short plays and ListenBrainz
 * estimates (same total as the "Minutes" tile). Pure, so the client can use it too. Names and
 * thresholds are edited in the dev panel since #35.
 */

/**
 * One listener title with its minimum minutes per range. Since #35 the tiers live in the database
 * (`listener_title_tiers`, edited in the dev panel) and are loaded with `loadListenerTiers()`
 * (`listener-tiers.ts`); these pure helpers take them as an argument. There are always 8 tiers
 * (the emblem styles and special titles (#34) use levels 1-8), rising per range.
 */
export type ListenerTierConfig = {
  /** 1-8. */
  level: number;
  title: string;
  /** Minimum minutes for this tier, per range. */
  thresholds: Record<ListeningRange, number>;
};

export const LISTENER_TIER_COUNT = 8;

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
  level: index + 1,
  title: title as string,
  thresholds: {
    month: month as number,
    "half-year": halfYear as number,
    year: year as number,
    lifetime: lifetime as number,
  },
}));

export type ListenerTier = {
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

function tierAt(
  tiers: readonly ListenerTierConfig[],
  range: ListeningRange,
  index: number,
): ListenerTier | null {
  const tier = tiers[index];
  if (!tier) return null;
  return { title: tier.title, level: tier.level, minMinutes: tier.thresholds[range] };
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
 * the tier's own name without one (so renaming a tier in #35 renames these too). Not tied to
 * minutes, so there's no next tier or progress.
 */
export function specialListenerTitle(
  tier: number,
  label: string | null,
  tiers: readonly ListenerTierConfig[] = DEFAULT_LISTENER_TIERS,
): ListenerTitle {
  const index = Math.min(tiers.length, Math.max(1, Math.round(tier))) - 1;
  const base = tiers[index];
  return {
    range: "lifetime",
    minutes: 0,
    tier: { title: label || base.title, level: base.level, minMinutes: 0 },
    next: null,
    minutesToNext: 0,
    progress: 1,
  };
}

/** One `listener_title_tiers` row (#35). */
export type ListenerTierRow = {
  level: number;
  name: string;
  min_month: number;
  min_half_year: number;
  min_year: number;
  min_lifetime: number;
};

/**
 * Rows from the database -> tiers, or null when they don't make a valid set (not exactly levels
 * 1-8, or minutes that don't rise), so a broken table never gives wrong titles.
 */
export function toListenerTiers(rows: readonly ListenerTierRow[]): ListenerTierConfig[] | null {
  const tiers = [...rows]
    .sort((a, b) => a.level - b.level)
    .map((row) => ({
      level: row.level,
      title: row.name,
      thresholds: {
        month: row.min_month,
        "half-year": row.min_half_year,
        year: row.min_year,
        lifetime: row.min_lifetime,
      },
    }));
  return listenerTiersError(tiers) ? null : tiers;
}

/** Why a set of tiers can't be used, or null. Also the panel's last check before saving. */
export function listenerTiersError(tiers: readonly ListenerTierConfig[]): string | null {
  if (tiers.length !== LISTENER_TIER_COUNT || tiers.some((t, i) => t.level !== i + 1)) {
    return "There must be exactly 8 tiers.";
  }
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
