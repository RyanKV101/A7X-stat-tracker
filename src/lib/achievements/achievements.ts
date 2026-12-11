/**
 * Hidden achievements (#48). The ids, categories and order match the `achievements` table; the
 * rules live in the database (`claim_achievements`), the names and descriptions here, so they can
 * be reworded without a migration. Names are A7X song / album titles. Descriptions never give an
 * easter egg's word away (#46): they say what happened, not what was typed.
 *
 * Adding one: a row in `achievements` + its rule in `claim_achievements` (migration) and an entry
 * here. A new easter egg also needs its trigger in `EASTER_EGGS` with the same id (`egg-<id>`).
 * Adding one takes the completion badges away from everyone until they earn the new one too (a
 * trigger in the database). The dev panel can turn achievements off or delete them.
 *
 * Client-safe: no server imports.
 */

import { EASTER_EGGS } from "@/lib/easter-eggs";

export const ACHIEVEMENT_CATEGORIES = [
  "quiz",
  "listening",
  "eggs",
  "social",
  "completion",
] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export type AchievementInfo = {
  id: string;
  category: AchievementCategory;
  name: string;
  /** Shown once earned (on the profile and in the toast). */
  description: string;
};

/** In display order (= `achievements.position`). */
export const ACHIEVEMENTS = [
  {
    id: "quiz-streak",
    category: "quiz",
    name: "Sounding the Seventh Trumpet",
    description: "Answered 7 quiz questions right in a row.",
  },
  {
    id: "album-run",
    category: "listening",
    name: "Seize the Day",
    description: "Played a whole album or EP in one go, nothing else in between.",
  },
  {
    id: "team-friend",
    category: "social",
    name: "Welcome to the Family",
    description: "Followed someone from the team, and they followed back.",
  },
  {
    id: "egg-nightmare",
    category: "eggs",
    name: "Darkness Surrounding",
    description: "Found the word that turns out the lights.",
  },
  {
    id: "egg-bat-country",
    category: "eggs",
    name: "Burn It Down",
    description: "Found the words that set the embers loose.",
  },
  {
    id: "egg-hail-to-the-king",
    category: "eggs",
    name: "Critical Acclaim",
    description: "Found the words that turn everything gold.",
  },
  {
    id: "egg-konami",
    category: "eggs",
    name: "Game Over",
    description: "Entered an old cheat code.",
  },
  {
    id: "eggs-all",
    category: "eggs",
    name: "The Wicked End",
    description: "Found every hidden word and code.",
  },
  {
    id: "all-achievements",
    category: "completion",
    name: "Afterlife",
    description: "Earned every other achievement on the site.",
  },
] as const satisfies readonly AchievementInfo[];

export type AchievementId = (typeof ACHIEVEMENTS)[number]["id"];

const BY_ID: ReadonlyMap<string, AchievementInfo> = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievementInfo(id: string): AchievementInfo | null {
  return BY_ID.get(id) ?? null;
}

export function isAchievementId(id: unknown): id is AchievementId {
  return typeof id === "string" && BY_ID.has(id);
}

/** An earned achievement as the app passes it around. */
export type EarnedAchievement = { id: AchievementId; earnedAt: string };

/** Turns rows from the database into known achievements (unknown ids are skipped). */
export function toEarnedAchievements(rows: unknown): EarnedAchievement[] {
  if (!Array.isArray(rows)) return [];
  const earned: EarnedAchievement[] = [];
  for (const row of rows) {
    if (typeof row !== "object" || row === null) continue;
    const { achievement_id: id, earned_at: earnedAt } = row as Record<string, unknown>;
    if (isAchievementId(id) && typeof earnedAt === "string") earned.push({ id, earnedAt });
  }
  return earned;
}

/** Which rules a check runs (`claim_achievements` p_scope). */
export const ACHIEVEMENT_SCOPES = ["all", "quiz", "listening", "social", "none"] as const;
export type AchievementScope = (typeof ACHIEVEMENT_SCOPES)[number];

/** An easter egg id from #46 (`EASTER_EGGS[].id`); its achievement is `egg-<id>`. */
export type AchievementEgg = string;

export function isAchievementEgg(value: unknown): value is AchievementEgg {
  return typeof value === "string" && EASTER_EGGS.some((egg) => egg.id === value);
}

export type AchievementCheck = { scope: AchievementScope; egg?: AchievementEgg };

/** Cache tag of the list of achievements that are on; the dev panel clears it after a change. */
export const ACHIEVEMENTS_TAG = "achievements";

/** Achievements from `ACHIEVEMENTS` that are on, in order (`activeIds` null = all of them). */
export function activeAchievements(
  activeIds: readonly string[] | null,
): (typeof ACHIEVEMENTS)[number][] {
  if (!activeIds) return [...ACHIEVEMENTS];
  return ACHIEVEMENTS.filter((a) => activeIds.includes(a.id));
}

/**
 * Window event that asks the achievement watcher (`AchievementToasts`, only rendered for logged-in
 * users) to check now, e.g. after a quiz answer was saved or an easter egg was found. Without a
 * watcher (logged out) nothing happens.
 */
export const ACHIEVEMENT_CHECK_EVENT = "a7x:achievement-check";

export function requestAchievementCheck(check: AchievementCheck): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<AchievementCheck>(ACHIEVEMENT_CHECK_EVENT, { detail: check }),
  );
}

/** Where earned achievements show on your own profile. */
export const ACHIEVEMENTS_ANCHOR = "achievements";
