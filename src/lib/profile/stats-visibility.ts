/**
 * Who may see a fan's stats (#32). Mirrors the `stats_visibility` enum in the database
 * (migration `20261207150000_stats_visibility.sql`), where `can_view_stats` enforces it. Pure
 * module: safe to import on the server and in the browser.
 */

export const STATS_VISIBILITIES = ["everyone", "followers", "only_me"] as const;
export type StatsVisibility = (typeof STATS_VISIBILITIES)[number];

export const DEFAULT_STATS_VISIBILITY: StatsVisibility = "everyone";

/** The two kinds of stats with their own setting. */
export const STATS_KINDS = ["listening", "quiz"] as const;
export type StatsKind = (typeof STATS_KINDS)[number];

export type StatsVisibilitySettings = Record<StatsKind, StatsVisibility>;

export function isStatsVisibility(value: unknown): value is StatsVisibility {
  return typeof value === "string" && (STATS_VISIBILITIES as readonly string[]).includes(value);
}

/** Unknown values (an old row, a bad form post) fall back to the default. */
export function toStatsVisibility(value: unknown): StatsVisibility {
  return isStatsVisibility(value) ? value : DEFAULT_STATS_VISIBILITY;
}

export const STATS_VISIBILITY_LABELS: Record<StatsVisibility, { label: string; hint: string }> = {
  everyone: {
    label: "Everyone",
    hint: "Anyone who opens your profile, also when they're not logged in.",
  },
  followers: {
    label: "Followers only",
    hint: "Fans who follow you. Anyone can follow you, so think of it as a soft barrier.",
  },
  only_me: {
    label: "Only me",
    hint: "Nobody else. You still see everything on your own profile and stats page.",
  },
};

export const STATS_KIND_LABELS: Record<StatsKind, { title: string; description: string }> = {
  listening: {
    title: "Listening stats",
    description: "Minutes, plays, top songs and albums and fun facts.",
  },
  quiz: {
    title: "Quiz stats",
    description: "Questions answered, accuracy per difficulty and streaks.",
  },
};

/** "your listening stats are visible to followers only" style phrase for the owner. */
export function audienceText(visibility: StatsVisibility): string {
  switch (visibility) {
    case "everyone":
      return "everyone";
    case "followers":
      return "your followers only";
    case "only_me":
      return "only you";
  }
}

/**
 * Whether someone other than the owner sees stats with this setting: a follower or any other fan
 * (logged in or not). Same rule as `can_view_stats` in the database; used by the public profile
 * preview (#37), which can't ask the database because the owner always sees their own stats.
 */
export function visibleToOthers(visibility: StatsVisibility, isFollower: boolean): boolean {
  return visibility === "everyone" || (visibility === "followers" && isFollower);
}
