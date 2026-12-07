import { notFound, unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

/**
 * Whether the logged-in user has the dev role (#33). The role lives in the database
 * (`dev_users`, read through `is_dev()`), so this is only a convenience for the UI and for failing
 * early: the `dev_*` functions check it again on every call. False when logged out or when the
 * check fails. Cached per request; reads cookies, so render callers inside <Suspense>.
 */
export const isDev = cache(async (): Promise<boolean> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("is_dev");
    return !error && data === true;
  } catch (error) {
    unstable_rethrow(error);
    return false;
  }
});

/** For dev pages: a 404 for everyone but devs, so the panel looks like it doesn't exist. */
export async function requireDev(): Promise<void> {
  if (!(await isDev())) notFound();
}
