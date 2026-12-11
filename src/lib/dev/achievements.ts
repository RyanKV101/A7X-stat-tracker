import { unstable_rethrow } from "next/navigation";

import { ACHIEVEMENT_CATEGORIES, type AchievementCategory } from "@/lib/achievements/achievements";
import { createClient } from "@/lib/supabase/server";

/** One achievement as the dev panel lists it (#48). */
export type DevAchievement = {
  id: string;
  category: AchievementCategory;
  position: number;
  active: boolean;
  earnedCount: number;
};

/** Same rule as the `achievements.id` check: lowercase words joined by single hyphens. */
export function isAchievementIdFormat(value: unknown): value is string {
  return typeof value === "string" && value.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

/**
 * Every achievement in the database with how many users earned it, in order
 * (`dev_list_achievements`, owner + devs). null when it can't be read.
 */
export async function listDevAchievements(): Promise<DevAchievement[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_list_achievements");
    if (error || !data) return null;
    return data.map((row) => ({
      id: row.id,
      category: (ACHIEVEMENT_CATEGORIES as readonly string[]).includes(row.category)
        ? row.category
        : "quiz",
      position: row.position,
      active: row.active,
      earnedCount: Number(row.earned_count),
    }));
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
