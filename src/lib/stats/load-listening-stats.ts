import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { getSongs } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

import { buildFunFacts, type FunFacts } from "./fun-facts";
import {
  buildRangeStats,
  LISTENING_RANGES,
  listeningRangeStart,
  type ListeningRange,
  type RangeStats,
} from "./listening-stats";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type ListeningStatsByRange = Partial<Record<ListeningRange, RangeStats>>;

/**
 * Listening stats for each of `ranges` (#24): one `listening_song_totals` call per range (at most
 * one row per song each) in parallel, combined with the cached song list. The DB function asks
 * `can_view_stats` whose plays the caller may see (the owner's privacy setting, #30/#32). `now` comes from the caller (render after `connection()`).
 * Throws on a failed query or song list; callers show their error state.
 */
export async function loadListeningStats(
  supabase: ServerClient,
  userId: string,
  now: Date,
  ranges: readonly ListeningRange[] = LISTENING_RANGES,
): Promise<ListeningStatsByRange> {
  const [songs, ...results] = await Promise.all([
    getSongs(),
    ...ranges.map(async (range) => {
      const since = listeningRangeStart(range, now);
      const { data, error } = await supabase.rpc("listening_song_totals", {
        p_user_id: userId,
        ...(since ? { p_since: since.toISOString() } : {}),
      });
      if (error) throw new Error(`Could not load listening stats (${range}): ${error.message}`);
      return { range, since, rows: data };
    }),
  ]);

  const stats: ListeningStatsByRange = {};
  for (const { range, since, rows } of results) {
    stats[range] = buildRangeStats(range, since, rows, songs);
  }
  return stats;
}

export type FunFactsByRange = Partial<Record<ListeningRange, FunFacts>>;

/**
 * Fun facts for each of `ranges` (#25): one `listening_fun_facts` call per range in parallel,
 * with the same range starts as the stats above. Throws on a failed query or song list.
 */
export async function loadFunFacts(
  supabase: ServerClient,
  userId: string,
  now: Date,
  ranges: readonly ListeningRange[] = LISTENING_RANGES,
): Promise<FunFactsByRange> {
  const [songs, ...results] = await Promise.all([
    getSongs(),
    ...ranges.map(async (range) => {
      const since = listeningRangeStart(range, now);
      const { data, error } = await supabase.rpc("listening_fun_facts", {
        p_user_id: userId,
        ...(since ? { p_since: since.toISOString() } : {}),
      });
      if (error) throw new Error(`Could not load fun facts (${range}): ${error.message}`);
      return { range, row: data?.[0] ?? null };
    }),
  ]);

  const facts: FunFactsByRange = {};
  for (const { range, row } of results) facts[range] = buildFunFacts(row, songs);
  return facts;
}

export type AllListeningStats = {
  stats: Record<ListeningRange, RangeStats>;
  /** Null when only the fun facts failed to load (#25); the stats still show. */
  funFacts: Record<ListeningRange, FunFacts> | null;
};

/**
 * Every range's stats + fun facts of one user, as /stats (#24) and the public profile (#30) show
 * them. Null when the stats can't be loaded; a fun facts failure only drops the fun facts.
 */
export async function loadAllListeningStats(
  supabase: ServerClient,
  userId: string,
  now: Date,
): Promise<AllListeningStats | null> {
  try {
    const [loaded, loadedFacts] = await Promise.all([
      loadListeningStats(supabase, userId, now),
      loadFunFacts(supabase, userId, now).catch((error: unknown) => {
        console.error(error);
        return null;
      }),
    ]);
    if (!LISTENING_RANGES.every((range) => loaded[range])) return null;
    const funFacts =
      loadedFacts && LISTENING_RANGES.every((range) => loadedFacts[range])
        ? (loadedFacts as Record<ListeningRange, FunFacts>)
        : null;
    return { stats: loaded as Record<ListeningRange, RangeStats>, funFacts };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
}

/**
 * Lifetime stats of one user, cached per request (#26): the profile's listener title and the
 * listening stats card both need them, so they share one query. Throws like `loadListeningStats`.
 */
export const loadLifetimeStats = cache(async (userId: string): Promise<RangeStats | null> => {
  await connection();
  const supabase = await createClient();
  return (await loadListeningStats(supabase, userId, new Date(), ["lifetime"])).lifetime ?? null;
});

/**
 * Lifetime minutes behind someone's listener title on their public profile (#32): exact when the
 * visitor may see their listening stats, otherwise only the minimum of the title tier they reached
 * (the `listener_title_minutes` DB function decides), so the title shows without the numbers.
 * Cached per request. Throws on a failed query; the caller shows a short note instead.
 */
export const loadListenerTitleMinutes = cache(async (userId: string): Promise<number> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("listener_title_minutes", { p_user_id: userId });
  if (error) throw new Error(`Could not load the listener title: ${error.message}`);
  return typeof data === "number" && data > 0 ? data : 0;
});
