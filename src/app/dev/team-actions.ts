"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { getStaffRole } from "@/lib/dev/access";
import { devErrorResult, NO_ROLE, SOMETHING_WRONG, type DevActionResult } from "@/lib/dev/errors";
import { canManageTeam, grantableRoles, STAFF_ROLE_LABELS, toStaffRole } from "@/lib/dev/roles";
import { isProfileId } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

/*
 * Team actions (#34): the owner gives and takes away the dev, head mod and mod roles; a head mod
 * only the mod role. The database (`dev_grant_role` / `dev_revoke_role`) checks the same rules
 * and logs `staff_role.grant` / `staff_role.revoke`.
 */

/** Gives `username` a role (or changes their role). */
export async function grantRole(rawUsername: string, rawRole: string): Promise<DevActionResult> {
  const actor = await getStaffRole();
  if (!canManageTeam(actor)) return NO_ROLE;
  const role = toStaffRole(rawRole);
  if (!role || !grantableRoles(actor).includes(role)) {
    return { status: "error", field: "role", message: "Pick one of the roles." };
  }
  const username = typeof rawUsername === "string" ? rawUsername.trim().replace(/^@+/, "") : "";
  if (!username) return { status: "error", field: "username", message: "Enter their username." };

  try {
    const supabase = await createClient();
    const { data: profile, error: findError } = await supabase
      .from("profiles")
      .select("id, username")
      .eq("username", username)
      .maybeSingle();
    if (findError) return SOMETHING_WRONG;
    if (!profile) {
      return {
        status: "error",
        field: "username",
        message: `Nobody has the username “${username}”.`,
      };
    }

    const { error } = await supabase.rpc("dev_grant_role", { p_user_id: profile.id, p_role: role });
    if (error) {
      return devErrorResult(error, {
        fields: { cannot_target_self: "username", user_not_verified: "username" },
        overrides: { cannot_target_self: "You can't change your own role." },
      });
    }
    revalidatePath("/", "layout");
    return {
      status: "ok",
      message: `@${profile.username} is now ${article(STAFF_ROLE_LABELS[role])}.`,
    };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

/** Takes away someone's role. */
export async function revokeRole(userId: string): Promise<DevActionResult> {
  if (!canManageTeam(await getStaffRole())) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("dev_revoke_role", { p_user_id: userId });
    if (error) {
      return devErrorResult(error, {
        overrides: { cannot_target_self: "You can't remove your own role." },
      });
    }
    revalidatePath("/", "layout");
    return { status: "ok", message: "Role removed." };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

function article(label: string): string {
  return `${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`;
}
