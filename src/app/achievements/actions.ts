"use server";

import {
  ACHIEVEMENT_SCOPES,
  isAchievementEgg,
  toEarnedAchievements,
  type EarnedAchievement,
} from "@/lib/achievements/achievements";
import { createClient } from "@/lib/supabase/server";

export type ClaimAchievementsResult = { earned: EarnedAchievement[] };

/**
 * Checks the logged-in user's achievements (#48) and returns the ones they earned but haven't seen
 * a toast for yet (the database marks them seen). The rules run in the database on the user's own
 * data; the browser only says which rules to run (`scope`) and, for an easter egg, which egg was
 * found. Logged out or on any error: nothing. Never throws.
 */
export async function claimAchievements(input: unknown): Promise<ClaimAchievementsResult> {
  const none: ClaimAchievementsResult = { earned: [] };
  if (typeof input !== "object" || input === null) return none;
  const { scope, egg } = input as Record<string, unknown>;
  if (!(ACHIEVEMENT_SCOPES as readonly unknown[]).includes(scope)) return none;
  // The egg is checked again by the database (it needs an achievement `egg-<id>`).
  if (egg !== undefined && !isAchievementEgg(egg)) return none;

  try {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    if (!claims?.claims?.sub) return none;
    const { data, error } = await supabase.rpc("claim_achievements", {
      p_scope: scope as string,
      ...(egg ? { p_egg: egg } : {}),
    });
    if (error) return none;
    return { earned: toEarnedAchievements(data) };
  } catch {
    return none;
  }
}
