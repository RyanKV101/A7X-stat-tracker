"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { getStaffRole } from "@/lib/dev/access";
import { devErrorResult, NO_ROLE, SOMETHING_WRONG, type DevActionResult } from "@/lib/dev/errors";
import {
  canManageTeam,
  grantableRoles,
  NO_STAFF_ROLE,
  STAFF_ROLE_LABELS,
  toTeamRoleChoice,
} from "@/lib/dev/roles";
import { devSearchProfiles, type DevProfileSearchResult } from "@/lib/dev/search";
import { isProfileId } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

/*
 * Team actions (#34, reworked in #43): the owner gives and takes away the dev, head mod and mod
 * roles; a head mod only the mod role. The database (`dev_grant_role` / `dev_revoke_role`) checks
 * the same rules and logs `staff_role.grant` / `staff_role.revoke`.
 */

/**
 * Search-as-you-type on `/dev/team` (#43): any profile by username or nickname, via
 * `dev_search_profiles` (same as "Find a user"). Only for the owner and head mods.
 */
export async function searchTeamCandidates(rawQuery: string): Promise<DevProfileSearchResult> {
  const query = typeof rawQuery === "string" ? rawQuery : "";
  if (!canManageTeam(await getStaffRole())) return { status: "error", query };
  return devSearchProfiles(query);
}

/**
 * Saves the role picked on a role card (#43): a role gives it (or changes the current one),
 * "none" takes them off the team.
 */
export async function saveTeamRole(userId: string, rawChoice: string): Promise<DevActionResult> {
  const actor = await getStaffRole();
  if (!canManageTeam(actor)) return NO_ROLE;
  if (!isProfileId(userId)) return SOMETHING_WRONG;
  const choice = toTeamRoleChoice(rawChoice);
  if (!choice || (choice !== NO_STAFF_ROLE && !grantableRoles(actor).includes(choice))) {
    return { status: "error", message: "Pick one of the roles." };
  }

  try {
    const supabase = await createClient();
    const { data: profile, error: findError } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    if (findError) return SOMETHING_WRONG;
    if (!profile) return { status: "error", message: "This user doesn't exist anymore." };

    if (choice === NO_STAFF_ROLE) {
      const { error } = await supabase.rpc("dev_revoke_role", { p_user_id: userId });
      if (error) {
        return devErrorResult(error, {
          overrides: { cannot_target_self: "You can't remove your own role." },
        });
      }
    } else {
      const { error } = await supabase.rpc("dev_grant_role", { p_user_id: userId, p_role: choice });
      if (error) {
        return devErrorResult(error, {
          overrides: { cannot_target_self: "You can't change your own role." },
        });
      }
    }

    revalidatePath("/", "layout");
    return {
      status: "ok",
      message:
        choice === NO_STAFF_ROLE
          ? `@${profile.username} is no longer on the team.`
          : `@${profile.username} is now ${article(STAFF_ROLE_LABELS[choice])}.`,
    };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

function article(label: string): string {
  return `${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`;
}
