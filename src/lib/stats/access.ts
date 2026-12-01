import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type StatsAccess = {
  userId: string;
  /** At least one play stored (from a Spotify file or Last.fm). Unlocks the stats page. */
  hasData: boolean;
  /** Set while the user waits for their Spotify export (#19). ISO timestamp. */
  exportRequestedAt: string | null;
};

export type StatsAccessResult =
  { status: "ok"; access: StatsAccess } | { status: "logged-out" } | { status: "error" };

/**
 * Decides what /stats shows (#19): locked (unlock screen), waiting for a Spotify export, or the
 * stats themselves. Like `getMyProfile()`, a failed query is "error", never "logged-out".
 * Cached per request. Reads cookies, so render callers inside <Suspense>.
 */
export const getStatsAccess = cache(async (): Promise<StatsAccessResult> => {
  try {
    const supabase = await createClient();
    const { data, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError) return { status: "error" };
    const userId = data?.claims?.sub;
    if (!userId) return { status: "logged-out" };

    const [plays, request] = await Promise.all([
      supabase.from("plays").select("id").eq("user_id", userId).limit(1),
      supabase
        .from("spotify_export_requests")
        .select("requested_at")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    if (plays.error || request.error) return { status: "error" };

    return {
      status: "ok",
      access: {
        userId,
        hasData: plays.data.length > 0,
        exportRequestedAt: request.data?.requested_at ?? null,
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});
