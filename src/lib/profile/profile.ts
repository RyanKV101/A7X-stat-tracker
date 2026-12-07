import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { USERNAME_PATTERN } from "@/lib/auth/validation";
import { supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { PROFILE_IMAGES_BUCKET } from "./images";
import { toStatsVisibility, type StatsVisibilitySettings } from "./stats-visibility";

export type MyProfile = {
  id: string;
  username: string;
  nickname: string | null;
  bio: string | null;
  avatarPath: string | null;
  bannerPath: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** Who may see this fan's stats (#32). Public, so the profile page can explain hidden stats. */
  statsVisibility: StatsVisibilitySettings;
};

/**
 * Public URL of an image in the `profile-images` bucket (#16). The database stores the path,
 * so the URL always follows the current Supabase project. Built locally, no request.
 */
export function profileImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${supabaseUrl}/storage/v1/object/public/${PROFILE_IMAGES_BUCKET}/${encoded}`;
}

export type MyProfileResult =
  { status: "ok"; profile: MyProfile } | { status: "logged-out" } | { status: "error" };

/**
 * The logged-in user's own profile row (#16). "logged-out" only when there's no session; a failed
 * query (Supabase down, migration missing) is "error", so callers never send a logged-in user to
 * the login page (which would send them straight back: a redirect loop).
 * Cached per request. Reads cookies, so render callers inside <Suspense>.
 */
export const getMyProfile = cache(async (): Promise<MyProfileResult> => {
  try {
    const supabase = await createClient();
    const { data, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError) return { status: "error" };
    const userId = data?.claims?.sub;
    if (!userId) return { status: "logged-out" };

    const { data: profile, error } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", userId)
      .maybeSingle();
    if (error || !profile) return { status: "error" };

    return { status: "ok", profile: toProfile(profile) };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});

const PROFILE_COLUMNS =
  "id, username, nickname, bio, avatar_path, banner_path, listening_visibility, quiz_visibility";

type ProfileRow = {
  id: string;
  username: string;
  nickname: string | null;
  bio: string | null;
  avatar_path: string | null;
  banner_path: string | null;
  listening_visibility: string;
  quiz_visibility: string;
};

function toProfile(row: ProfileRow): MyProfile {
  return {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    bio: row.bio,
    avatarPath: row.avatar_path,
    bannerPath: row.banner_path,
    avatarUrl: profileImageUrl(row.avatar_path),
    bannerUrl: profileImageUrl(row.banner_path),
    statsVisibility: {
      listening: toStatsVisibility(row.listening_visibility),
      quiz: toStatsVisibility(row.quiz_visibility),
    },
  };
}

export type ProfileByUsernameResult =
  { status: "ok"; profile: MyProfile } | { status: "not-found" } | { status: "error" };

/**
 * Anyone's profile by username (#29, the public page `/u/<username>`). Usernames are citext, so
 * the match ignores case; the result carries the real casing (the page redirects to it).
 * Profiles are public read, so this works logged out too. Cached per request; reads cookies.
 */
export const getProfileByUsername = cache(
  async (username: string): Promise<ProfileByUsernameResult> => {
    // Anything that can't be a username is a 404 without asking the database.
    if (!USERNAME_PATTERN.test(username)) return { status: "not-found" };
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("username", username)
        .maybeSingle();
      if (error) return { status: "error" };
      if (!data) return { status: "not-found" };
      return { status: "ok", profile: toProfile(data) };
    } catch (error) {
      unstable_rethrow(error);
      return { status: "error" };
    }
  },
);

const PROFILE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when `value` looks like a profile id (a UUID). */
export function isProfileId(value: unknown): value is string {
  return typeof value === "string" && PROFILE_ID_PATTERN.test(value);
}

/**
 * Anyone's profile by id (#33, the dev panel links to profiles by id because usernames can
 * change). Profiles are public read. Cached per request; reads cookies.
 */
export const getProfileById = cache(async (id: string): Promise<ProfileByUsernameResult> => {
  if (!isProfileId(id)) return { status: "not-found" };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) return { status: "error" };
    if (!data) return { status: "not-found" };
    return { status: "ok", profile: toProfile(data) };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});
