"use server";

import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { achievementInfo, ACHIEVEMENTS_TAG } from "@/lib/achievements/achievements";
import { getStaffRole } from "@/lib/dev/access";
import { isAchievementIdFormat } from "@/lib/dev/achievements";
import { devErrorResult, NO_ROLE, SOMETHING_WRONG, type DevActionResult } from "@/lib/dev/errors";
import { hasDevPowers } from "@/lib/dev/roles";
import { createClient } from "@/lib/supabase/server";

/*
 * Achievements in the dev panel (#48, owner + devs): turn one off or on, or delete it for good.
 * The role is checked here and again in the database function, which makes the change and writes
 * the audit row in one transaction. Every change clears the cached list of achievements that are
 * on (`updateTag`), so profiles follow on the next request.
 */

async function devsOnly(): Promise<boolean> {
  return hasDevPowers(await getStaffRole());
}

function nameOf(id: string): string {
  return achievementInfo(id)?.name ?? id;
}

export async function setAchievementActive(id: string, active: boolean): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isAchievementIdFormat(id) || typeof active !== "boolean") return SOMETHING_WRONG;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_set_achievement_active", {
      p_id: id,
      p_active: active,
    });
    if (error) return devErrorResult(error);
    updateTag(ACHIEVEMENTS_TAG);
    const state = active ? "on" : "off";
    return {
      status: "ok",
      message: data ? `"${nameOf(id)}" is now ${state}.` : `"${nameOf(id)}" was already ${state}.`,
    };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

export async function deleteAchievement(id: string): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isAchievementIdFormat(id)) return SOMETHING_WRONG;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_delete_achievement", { p_id: id });
    if (error) return devErrorResult(error);
    updateTag(ACHIEVEMENTS_TAG);
    const earned = Number(data ?? 0);
    return {
      status: "ok",
      message: `"${nameOf(id)}" is deleted${earned > 0 ? `, and taken away from ${earned === 1 ? "1 user" : `${earned.toLocaleString("en-US")} users`}` : ""}.`,
    };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}
