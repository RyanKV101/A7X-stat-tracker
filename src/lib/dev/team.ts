import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { profileImageUrl } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

import { toStaffRole, type StaffRole } from "./roles";

export type StaffMember = {
  userId: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  role: StaffRole;
  grantedAt: string;
  grantedBy: string | null;
};

/**
 * Everyone with a staff role (#34), owner first, then devs, head mods and mods (oldest first).
 * Any staff member may see the list. Null on failure. Cached per request; reads cookies.
 */
export const listStaff = cache(async (): Promise<StaffMember[] | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_list_staff");
    if (error) return null;
    return data.flatMap((row) => {
      const role = toStaffRole(row.role);
      return role
        ? [
            {
              userId: row.user_id,
              username: row.username,
              nickname: row.nickname || null,
              avatarUrl: profileImageUrl(row.avatar_path),
              role,
              grantedAt: row.granted_at,
              grantedBy: row.granted_by_username || null,
            },
          ]
        : [];
    });
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});
