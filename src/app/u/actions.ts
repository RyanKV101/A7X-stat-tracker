"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type FollowResult =
  | { status: "ok"; following: boolean }
  | { status: "logged-out" }
  | { status: "error"; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Follow or unfollow a fan (#29). The follower is always the logged-in user (RLS checks it too);
 * the browser only says who and which way. Idempotent: following twice or unfollowing someone you
 * don't follow just ends in the asked state. Never throws.
 */
export async function setFollow(profileId: unknown, follow: unknown): Promise<FollowResult> {
  if (typeof profileId !== "string" || !UUID.test(profileId) || typeof follow !== "boolean") {
    return { status: "error", message: "Something went wrong. Please reload the page." };
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return { status: "logged-out" };
    if (userId === profileId) {
      return { status: "error", message: "You can't follow yourself." };
    }

    if (follow) {
      const { error } = await supabase
        .from("follows")
        .insert({ follower_id: userId, following_id: profileId });
      // 23505 = already following (double click, other tab): that's the asked state.
      if (error && error.code !== "23505") {
        // 23503 = the profile doesn't exist (any more).
        if (error.code === "23503") {
          return { status: "error", message: "This fan's account doesn't exist anymore." };
        }
        return { status: "error", message: "Couldn't follow right now. Please try again." };
      }
    } else {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", userId)
        .eq("following_id", profileId);
      if (error) {
        return { status: "error", message: "Couldn't unfollow right now. Please try again." };
      }
    }
  } catch {
    return { status: "error", message: "Something went wrong. Please try again." };
  }

  // Counts and lists on public profiles and your own profile change.
  revalidatePath("/u/[username]", "layout");
  revalidatePath("/profile");
  return { status: "ok", following: follow };
}
