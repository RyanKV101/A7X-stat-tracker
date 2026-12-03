import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Where the Spotify file stops and ListenBrainz takes over (#23), read from the
 * `listening_coverage` view so the app and the stats queries use the same line:
 * - `spotifyUntil`: how far the Spotify file reaches (latest export end date, or the latest file
 *   play when an upload was interrupted before it finished);
 * - `listenBrainzFrom`: the next midnight (Europe/Amsterdam) after that; ListenBrainz plays only
 *   count from here on.
 * Null = no Spotify data, ListenBrainz covers everything. ISO timestamps.
 */
export type ListeningCoverage = { spotifyUntil: string; listenBrainzFrom: string };

/** Throws on a failed query (callers turn that into their "error" state). */
export async function getListeningCoverage(
  supabase: ServerClient,
  userId: string,
): Promise<ListeningCoverage | null> {
  const { data, error } = await supabase
    .from("listening_coverage")
    .select("spotify_until, listenbrainz_from")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the listening coverage: ${error.message}`);
  if (!data?.spotify_until || !data.listenbrainz_from) return null;
  return { spotifyUntil: data.spotify_until, listenBrainzFrom: data.listenbrainz_from };
}

/**
 * Whether a number is exact (only Spotify file plays: real `ms_played`), an estimate (only
 * ListenBrainz plays: song length per play) or a mix of both. Null when no plays count.
 * Stats queries on `listening_plays` count both kinds (`is_estimate`) and pass them here.
 */
export type Precision = "exact" | "estimate" | "mixed";

export function precisionOf(counts: { exact: number; estimated: number }): Precision | null {
  const exact = Math.max(0, counts.exact);
  const estimated = Math.max(0, counts.estimated);
  if (exact === 0 && estimated === 0) return null;
  if (estimated === 0) return "exact";
  if (exact === 0) return "estimate";
  return "mixed";
}

/** The `precisionOf` result for a list of plays from `listening_plays`. */
export function precisionOfPlays(
  plays: Iterable<{ is_estimate: boolean | null }>,
): Precision | null {
  let exact = 0;
  let estimated = 0;
  for (const play of plays) {
    if (play.is_estimate) estimated += 1;
    else exact += 1;
  }
  return precisionOf({ exact, estimated });
}
