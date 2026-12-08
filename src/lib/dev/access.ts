import { notFound, unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { hasDevPowers, toStaffRole, type StaffRole } from "./roles";

/**
 * The logged-in user's staff role (#34: owner / dev / head_mod / mod), or null. The role lives in
 * the database (`dev_users`, read through `staff_role()`), so this is only for the UI and for
 * failing early: every dev_* function checks it again. Null when logged out or when the check
 * fails. Cached per request; reads cookies, so render callers inside <Suspense>.
 */
export const getStaffRole = cache(async (): Promise<StaffRole | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("staff_role");
    return error ? null : toStaffRole(data);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});

/** Owner or dev (#33; mods are staff but not devs since #34). */
export async function isDev(): Promise<boolean> {
  return hasDevPowers(await getStaffRole());
}

/** For panel pages: a 404 for everyone without a staff role, so the panel looks like it doesn't exist. */
export async function requireStaff(): Promise<StaffRole> {
  const role = await getStaffRole();
  if (!role) notFound();
  return role;
}

/** For dev-only pages (owner + dev): a 404 for mods and everyone else. */
export async function requireDev(): Promise<StaffRole> {
  const role = await getStaffRole();
  if (!hasDevPowers(role)) notFound();
  return role as StaffRole;
}
