import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { profileImageUrl } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

import { FAN_QUERY_MIN, FAN_SEARCH_LIMIT, normalizeFanQuery } from "./search-query";

export type FanSearchEntry = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
};

export type FanSearchResult =
  | { status: "empty" }
  | { status: "too-short"; query: string }
  | { status: "ok"; query: string; entries: FanSearchEntry[]; total: number }
  | { status: "error"; query: string };

/**
 * Searches fans by username and nickname (#31) via the `search_profiles` DB function: verified
 * accounts only, best matches first (exact, starts with, contains), at most `FAN_SEARCH_LIMIT`.
 * Profiles are public, so this works logged out too. Cached per request; reads cookies, so render
 * callers inside <Suspense>.
 */
export const searchFans = cache(async (rawQuery: unknown): Promise<FanSearchResult> => {
  const query = normalizeFanQuery(rawQuery);
  if (!query) return { status: "empty" };
  if ([...query].length < FAN_QUERY_MIN) return { status: "too-short", query };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("search_profiles", {
      p_query: query,
      p_limit: FAN_SEARCH_LIMIT,
    });
    if (error) return { status: "error", query };

    return {
      status: "ok",
      query,
      entries: data.map((row) => ({
        id: row.id,
        username: row.username,
        nickname: row.nickname || null,
        avatarUrl: profileImageUrl(row.avatar_path),
      })),
      total: data[0]?.total_matches ?? 0,
    };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error", query };
  }
});
