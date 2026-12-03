import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { getListenBrainzStatus, type ListenBrainzStatus } from "@/lib/listenbrainz/connection";
import { createClient } from "@/lib/supabase/server";

import { getListeningCoverage, type ListeningCoverage } from "./listening";

export type StatsAccess = {
  userId: string;
  /** At least one play stored (from a Spotify file or ListenBrainz). Unlocks the stats page. */
  hasData: boolean;
  /** Set while the user waits for their Spotify export (#19). ISO timestamp. */
  exportRequestedAt: string | null;
  /**
   * The Spotify upload that reaches furthest (#21): its export end date ("data up to") and when
   * it was uploaded. Null when no upload finished yet (also after an interrupted upload).
   */
  spotifyImport: SpotifyImportInfo | null;
  /** The ListenBrainz connection (#22), null when not connected. */
  listenBrainz: ListenBrainzStatus | null;
  /** Where the Spotify file stops and ListenBrainz takes over (#23), null without Spotify data. */
  coverage: ListeningCoverage | null;
};

export type SpotifyImportInfo = { exportEndDate: string; uploadedAt: string };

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

    const [plays, request, latestImport, listenBrainz, coverage] = await Promise.all([
      supabase.from("plays").select("id").eq("user_id", userId).limit(1),
      supabase
        .from("spotify_export_requests")
        .select("requested_at")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("listening_imports")
        .select("export_end_date, uploaded_at")
        .eq("user_id", userId)
        .order("export_end_date", { ascending: false })
        .order("uploaded_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      getListenBrainzStatus(supabase, userId),
      getListeningCoverage(supabase, userId),
    ]);
    if (plays.error || request.error || latestImport.error) return { status: "error" };

    return {
      status: "ok",
      access: {
        userId,
        hasData: plays.data.length > 0,
        exportRequestedAt: request.data?.requested_at ?? null,
        spotifyImport: latestImport.data
          ? {
              exportEndDate: latestImport.data.export_end_date,
              uploadedAt: latestImport.data.uploaded_at,
            }
          : null,
        listenBrainz,
        coverage,
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});
