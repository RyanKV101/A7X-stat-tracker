import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import type { SpecialTitleRef } from "@/lib/stats/listener-title";
import { createClient } from "@/lib/supabase/server";

/** A special title: its tier (by id since #38, with the level as a fallback) and custom text. */
export type TitleOverride = SpecialTitleRef;

/**
 * The special listener title the team gave a profile (#34), or null. Public (it replaces the
 * earned lifetime title on the profile), so this works logged out too. Null when there's none or
 * the query fails (the earned title shows then). Cached per request; reads cookies.
 */
export const getTitleOverride = cache(async (profileId: string): Promise<TitleOverride | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profile_title_overrides")
      .select("tier_id, tier, label")
      .eq("profile_id", profileId)
      .maybeSingle();
    if (error || !data) return null;
    return { tierId: data.tier_id, level: data.tier, label: data.label || null };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});
