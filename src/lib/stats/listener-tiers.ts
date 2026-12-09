import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { createPublicClient } from "@/lib/supabase/public";

import { DEFAULT_LISTENER_TIERS, toListenerTiers, type ListenerTierConfig } from "./listener-title";

/** Cache tag of the listener titles (#35); the dev panel clears it after saving them. */
export const LISTENER_TITLES_TAG = "listener-titles";

/**
 * The listener titles from `listener_title_tiers` (#35; 3-15 tiers since #38). Cached on the server for an hour;
 * `updateTag(LISTENER_TITLES_TAG)` clears it. Throws when the rows can't be read or don't make a
 * valid set.
 */
export async function getListenerTiers(): Promise<ListenerTierConfig[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(LISTENER_TITLES_TAG);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("listener_title_tiers")
    .select("id, level, name, emblem, min_month, min_half_year, min_year, min_lifetime")
    .order("level");
  if (error) throw new Error(`Could not load listener titles: ${error.message}`);
  const tiers = toListenerTiers(data);
  if (!tiers) throw new Error("listener_title_tiers doesn't hold a valid ladder");
  return tiers;
}

/**
 * The listener titles for pages: the database's, or the #26 defaults when they can't be loaded
 * (a title is never worth an error page). The fallback isn't cached, so the next request tries
 * the database again.
 */
export async function loadListenerTiers(): Promise<readonly ListenerTierConfig[]> {
  try {
    return await getListenerTiers();
  } catch (error) {
    unstable_rethrow(error);
    return DEFAULT_LISTENER_TIERS;
  }
}
