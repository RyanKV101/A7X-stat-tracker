import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

import { ACHIEVEMENTS_TAG, toEarnedAchievements, type EarnedAchievement } from "./achievements";

/**
 * Someone's earned achievements (#48) the way the logged-in visitor (or a logged-out one) may see
 * them: all of your own, others' filtered by their stats settings in the database
 * (`profile_achievements`); turned-off ones are left out. null when the query fails. Cached per
 * request; reads cookies, so render callers inside <Suspense>.
 */
export const getProfileAchievements = cache(
  async (userId: string): Promise<EarnedAchievement[] | null> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("profile_achievements", { p_user_id: userId });
      if (error) return null;
      return toEarnedAchievements(data);
    } catch (error) {
      unstable_rethrow(error);
      return null;
    }
  },
);

/**
 * Ids of the achievements that exist and are on, in order. Cached on the server; the dev panel
 * clears it (`updateTag(ACHIEVEMENTS_TAG)`) when it turns one off or deletes one. null when the
 * table can't be read (then every achievement in the app shows); never throws, since an error
 * inside a cached function breaks the prerender (#36).
 */
export async function loadActiveAchievementIds(): Promise<string[] | null> {
  "use cache";
  cacheTag(ACHIEVEMENTS_TAG);
  try {
    const { data, error } = await createPublicClient()
      .from("achievements")
      .select("id")
      .eq("active", true)
      .order("position");
    if (error) {
      cacheLife("minutes");
      return null;
    }
    cacheLife("hours");
    return data.map((row) => row.id);
  } catch {
    cacheLife("minutes");
    return null;
  }
}
