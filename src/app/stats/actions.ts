"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type ExportRequestState = { status: "idle" | "success" | "error"; message?: string };

const NOT_LOGGED_IN = "You're no longer logged in. Log in again and retry.";
const SOMETHING_WENT_WRONG = "Something went wrong while saving. Please try again.";

async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
}

/**
 * "I've requested my export" (#19): stores today as the request date, so /stats shows the
 * waiting state on every device. Pressing it again ("I requested it again") restarts the wait.
 */
export async function markSpotifyExportRequested(): Promise<ExportRequestState> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { error } = await supabase
    .from("spotify_export_requests")
    .upsert({ user_id: userId, requested_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { status: "error", message: SOMETHING_WENT_WRONG };

  revalidatePath("/stats");
  return { status: "success" };
}

/** "I didn't request it": back to the unlock screen. */
export async function cancelSpotifyExportRequest(): Promise<ExportRequestState> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { error } = await supabase.from("spotify_export_requests").delete().eq("user_id", userId);
  if (error) return { status: "error", message: SOMETHING_WENT_WRONG };

  revalidatePath("/stats");
  return { status: "success" };
}
