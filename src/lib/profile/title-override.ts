import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type TitleOverride = {
  /** 1-8: the emblem, and the title when there's no custom label. */
  tier: number;
  /** Custom title text, or null for the tier's own name. */
  label: string | null;
};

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
      .select("tier, label")
      .eq("profile_id", profileId)
      .maybeSingle();
    if (error || !data) return null;
    return { tier: data.tier, label: data.label || null };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});
