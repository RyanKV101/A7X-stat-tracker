import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { PROFILE_IMAGES_BUCKET } from "./images";

export type MyProfile = {
  id: string;
  username: string;
  nickname: string | null;
  bio: string | null;
  avatarPath: string | null;
  bannerPath: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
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
      .select("id, username, nickname, bio, avatar_path, banner_path")
      .eq("id", userId)
      .maybeSingle();
    if (error || !profile) return { status: "error" };

    return {
      status: "ok",
      profile: {
        id: profile.id,
        username: profile.username,
        nickname: profile.nickname,
        bio: profile.bio,
        avatarPath: profile.avatar_path,
        bannerPath: profile.banner_path,
        avatarUrl: profileImageUrl(profile.avatar_path),
        bannerUrl: profileImageUrl(profile.banner_path),
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});
