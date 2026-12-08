import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { profileImageUrl } from "@/lib/profile/profile";
import { toStaffRole, type StaffRole } from "@/lib/dev/roles";
import { FAN_QUERY_MIN, normalizeFanQuery } from "@/lib/social/search-query";
import { createClient } from "@/lib/supabase/server";

export const DEV_SEARCH_LIMIT = 20;

export type DevProfileEntry = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  /** False for sign-ups that never confirmed their email (hidden from the public fan search). */
  verified: boolean;
  /** Suspended right now (#34). */
  suspended: boolean;
  /** Team role (#34), or null. */
  role: StaffRole | null;
  tagCount: number;
};

export type DevProfileSearchResult =
  | { status: "empty" }
  | { status: "too-short"; query: string }
  | { status: "ok"; query: string; entries: DevProfileEntry[]; total: number }
  | { status: "error"; query: string };

/**
 * Finds any profile by username or nickname for the dev panel (#33), via `dev_search_profiles`:
 * same matching and ranking as the fan search (#31), but unverified sign-ups are included. The
 * database refuses everyone without a staff role (#34). Cached per request; reads cookies.
 */
export const devSearchProfiles = cache(
  async (rawQuery: unknown): Promise<DevProfileSearchResult> => {
    const query = normalizeFanQuery(rawQuery);
    if (!query) return { status: "empty" };
    if ([...query].length < FAN_QUERY_MIN) return { status: "too-short", query };

    try {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("dev_search_profiles", {
        p_query: query,
        p_limit: DEV_SEARCH_LIMIT,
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
          verified: row.verified,
          suspended: row.suspended,
          role: toStaffRole(row.role),
          tagCount: row.tag_count,
        })),
        total: data[0]?.total_matches ?? 0,
      };
    } catch (error) {
      unstable_rethrow(error);
      return { status: "error", query };
    }
  },
);
