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
 * one row per song each) in parallel, combined with the cached song list. RLS decides whose plays
 * count, so today only your own. `now` comes from the caller (render after `connection()`).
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

/**
 * Lifetime stats of one user, cached per request (#26): the profile's listener title and the
 * listening stats card both need them, so they share one query. Throws like `loadListeningStats`.
 */
export const loadLifetimeStats = cache(async (userId: string): Promise<RangeStats | null> => {
  await connection();
  const supabase = await createClient();
  return (await loadListeningStats(supabase, userId, new Date(), ["lifetime"])).lifetime ?? null;
});
