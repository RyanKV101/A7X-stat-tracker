import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { STATS_KINDS, type StatsKind } from "@/lib/profile/stats-visibility";
import { createClient } from "@/lib/supabase/server";

export type StatsViewAccess = Record<StatsKind, boolean>;

/**
 * Which of `userId`'s stats the current visitor may see (#32), straight from the database's
 * `can_view_stats` (the same check the stats functions use), so the page and the data always
 * agree. Null when the check fails: callers then render the stats sections as usual, which stay
 * safe because the stats functions check again. Cached per request; reads cookies.
 */
export const getStatsViewAccess = cache(async (userId: string): Promise<StatsViewAccess | null> => {
  try {
    const supabase = await createClient();
    const results = await Promise.all(
      STATS_KINDS.map((kind) =>
        supabase.rpc("can_view_stats", { p_user_id: userId, p_kind: kind }),
      ),
    );
    if (results.some((result) => result.error || typeof result.data !== "boolean")) return null;
    const [listening, quiz] = results.map((result) => result.data === true);
    return { listening, quiz };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
});
