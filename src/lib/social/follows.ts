import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { profileImageUrl } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

/**
 * Follows (#29). The `follows` table (#3) is public read; only the follower can insert or delete
 * their own row (RLS + grants since #8), and the table forbids following yourself. All reads here
 * use the visitor's session client, so they work logged out too. Every loader is cached per
 * request and reads cookies: render callers inside <Suspense>.
 */

export type FollowCounts = { followers: number; following: number };

/** Follower and following counts of a profile, or null when they couldn't be loaded. */
export const getFollowCounts = cache(async (userId: string): Promise<FollowCounts | null> => {
  try {
    const supabase = await createClient();
    const [followers, following] = await Promise.all([
      supabase
        .from("follows")
        .select("follower_id", { count: "exact", head: true })
        .eq("following_id", userId),
      supabase
        .from("follows")
        .select("following_id", { count: "exact", head: true })
        .eq("follower_id", userId),
    ]);
    if (followers.error || following.error) return null;
    return { followers: followers.count ?? 0, following: following.count ?? 0 };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});

export type FollowState = {
  /** The viewer follows this profile. */
  following: boolean;
  /** This profile follows the viewer ("Follows you"). */
  followsYou: boolean;
};

/** How the viewer and another profile are connected, or null when it couldn't be loaded. */
export const getFollowState = cache(
  async (viewerId: string, profileId: string): Promise<FollowState | null> => {
    if (viewerId === profileId) return { following: false, followsYou: false };
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("follows")
        .select("follower_id, following_id")
        .in("follower_id", [viewerId, profileId])
        .in("following_id", [viewerId, profileId]);
      if (error) return null;
      return {
        following: data.some((row) => row.follower_id === viewerId),
        followsYou: data.some((row) => row.follower_id === profileId),
      };
    } catch (error) {
      unstable_rethrow(error);
      return null;
    }
  },
);

export type FollowListKind = "followers" | "following";

export const FOLLOW_LIST_PAGE_SIZE = 30;

export type FollowListEntry = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  /** When the follow happened. */
  since: string;
};

export type FollowList = {
  entries: FollowListEntry[];
  total: number;
  page: number;
  pageCount: number;
};

/**
 * One page of someone's followers or of who they follow, newest follow first. `page` starts at
 * 1; a page past the end comes back empty (with the real total and page count). Null on failure.
 */
export const getFollowList = cache(
  async (userId: string, kind: FollowListKind, page: number): Promise<FollowList | null> => {
    const from = (page - 1) * FOLLOW_LIST_PAGE_SIZE;
    const to = from + FOLLOW_LIST_PAGE_SIZE - 1;
    try {
      const supabase = await createClient();
      // Followers: rows pointing at this user, show the follower. Following: rows from this
      // user, show who they follow. Two FKs to profiles, so the embed names its constraint.
      const query =
        kind === "followers"
          ? supabase
              .from("follows")
              .select(
                "created_at, profile:profiles!follows_follower_id_fkey(id, username, nickname, avatar_path)",
                { count: "exact" },
              )
              .eq("following_id", userId)
          : supabase
              .from("follows")
              .select(
                "created_at, profile:profiles!follows_following_id_fkey(id, username, nickname, avatar_path)",
                { count: "exact" },
              )
              .eq("follower_id", userId);

      const { data, count, error } = await query
        .order("created_at", { ascending: false })
        .order(kind === "followers" ? "follower_id" : "following_id")
        .range(from, to);
      // PostgREST answers a range past the end with 416 (PGRST103); that's an empty page.
      if (error && error.code !== "PGRST103") return null;

      const total = count ?? 0;
      return {
        entries: (data ?? []).flatMap((row) =>
          row.profile
            ? [
                {
                  id: row.profile.id,
                  username: row.profile.username,
                  nickname: row.profile.nickname,
                  avatarUrl: profileImageUrl(row.profile.avatar_path),
                  since: row.created_at,
                },
              ]
            : [],
        ),
        total,
        page,
        pageCount: Math.max(1, Math.ceil(total / FOLLOW_LIST_PAGE_SIZE)),
      };
    } catch (error) {
      unstable_rethrow(error);
      return null;
    }
  },
);

/**
 * Which of these profiles the viewer follows, for the buttons in a list. Empty on failure, so a
 * list still shows (a button then says "Follow" and the action sorts out an existing follow).
 */
export async function getFollowedIds(viewerId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", viewerId)
      .in("following_id", ids);
    if (error) return new Set();
    return new Set(data.map((row) => row.following_id));
  } catch (error) {
    unstable_rethrow(error);
    return new Set();
  }
}

/** Parses `?page=`: a whole number from 1, anything else is page 1. */
export function parseListPage(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value)) return 1;
  return Number(value);
}
