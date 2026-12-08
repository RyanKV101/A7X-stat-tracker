import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { toStaffRole, type StaffRole } from "@/lib/dev/roles";
import { profileImageUrl } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  /** Nickname, username or the part of the email before the @, whichever exists first. */
  name: string;
  username: string | null;
  avatarUrl: string | null;
  /**
   * Staff role (#33, roles since #34): shows the Dev/Mod panel link. Not a permission check by
   * itself; the panel and the database check the role again.
   */
  staffRole: StaffRole | null;
};

/**
 * The logged-in user for this request, or null when logged out.
 * Cached per request, so the header and a page can both call it.
 * Never throws: when Supabase can't be reached the visitor is treated as logged out.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (!claims) return null;

    const [{ data: profile }, { data: staffRole }] = await Promise.all([
      supabase
        .from("profiles")
        .select("username, nickname, avatar_path")
        .eq("id", claims.sub)
        .maybeSingle(),
      supabase.rpc("staff_role"),
    ]);

    const email = typeof claims.email === "string" ? claims.email : null;

    return {
      id: claims.sub,
      name: profile?.nickname || profile?.username || email?.split("@")[0] || "Fan",
      username: profile?.username ?? null,
      avatarUrl: profileImageUrl(profile?.avatar_path),
      staffRole: toStaffRole(staffRole),
    };
  } catch (error) {
    // Let Next.js handle its own control-flow errors (e.g. switching to dynamic rendering).
    unstable_rethrow(error);
    return null;
  }
});
