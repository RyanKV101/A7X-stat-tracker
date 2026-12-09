import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type MyAccount = {
  id: string;
  email: string;
  /** Set while an email change waits for confirmation (#18). */
  newEmail: string | null;
  username: string;
};

export type MyAccountResult =
  { status: "ok"; account: MyAccount } | { status: "logged-out" } | { status: "error" };

/**
 * The logged-in user's account details for Settings > Security (`/settings/security`, #18/#37).
 * Uses `getUser()` (a request to Supabase Auth) instead of the JWT claims, so the email and a pending email change are current.
 * Like `getMyProfile()`, a failed request is "error", never "logged-out" (no redirect loops).
 * Cached per request. Reads cookies, so render callers inside <Suspense>.
 */
export const getMyAccount = cache(async (): Promise<MyAccountResult> => {
  try {
    const supabase = await createClient();
    const { data: claims, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError) return { status: "error" };
    if (!claims?.claims?.sub) return { status: "logged-out" };

    const [{ data: auth, error: userError }, { data: profile, error: profileError }] =
      await Promise.all([
        supabase.auth.getUser(),
        supabase.from("profiles").select("username").eq("id", claims.claims.sub).maybeSingle(),
      ]);
    if (userError || !auth.user?.email || profileError || !profile) return { status: "error" };

    return {
      status: "ok",
      account: {
        id: auth.user.id,
        email: auth.user.email,
        newEmail: auth.user.new_email || null,
        username: profile.username,
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});
