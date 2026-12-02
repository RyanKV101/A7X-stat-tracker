"use server";

import { revalidatePath } from "next/cache";

import {
  EARLIEST_PLAY,
  IMPORT_BATCH_SIZE,
  type ImportPlay,
  validateImportPlay,
} from "@/lib/stats/spotify-history";
import { type SyncFailure, type SyncStepResult, syncLastfmStep } from "@/lib/lastfm/sync";
import { createAdminClient } from "@/lib/supabase/admin";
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

// ---------------------------------------------------------------------------------------------
// Spotify upload (#20)
// ---------------------------------------------------------------------------------------------

export type ImportBatchResult =
  { status: "ok"; added: number } | { status: "error"; message: string };
export type FinishImportResult = { status: "ok" } | { status: "error"; message: string };

const SAVE_FAILED =
  "Saving your plays failed. Please try again; plays that were saved won't be counted twice.";
const SONGS_CHANGED =
  "Our song list changed during your upload. Reload the page and upload the file again.";
const BROKEN_PLAYS =
  "Some plays in this file look broken. Download your export from Spotify again and retry.";

/**
 * Stores one batch of Spotify plays (#20). The browser already parsed the file and only sends
 * `{ songId, playedAt, msPlayed, skipped }` per Avenged Sevenfold play; every value is checked
 * again here. Plays that already exist (same song + time, see the `plays` unique key) are skipped,
 * so retrying or re-uploading never counts a play twice. Returns how many new plays were added.
 * Runs with the user's own session, so RLS only lets it write their own plays.
 */
export async function importSpotifyPlays(plays: unknown): Promise<ImportBatchResult> {
  if (!Array.isArray(plays) || plays.length === 0 || plays.length > IMPORT_BATCH_SIZE) {
    return { status: "error", message: BROKEN_PLAYS };
  }
  const now = Date.now();
  const valid: ImportPlay[] = [];
  for (const play of plays) {
    const checked = validateImportPlay(play, now);
    if (!checked) return { status: "error", message: BROKEN_PLAYS };
    valid.push(checked);
  }

  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { data, error } = await supabase
    .from("plays")
    .upsert(
      valid.map((play) => ({
        user_id: userId,
        song_id: play.songId,
        played_at: play.playedAt,
        ms_played: play.msPlayed,
        skipped: play.skipped,
        source: "spotify_file" as const,
        is_estimate: false,
      })),
      { onConflict: "user_id,source,song_id,played_at", ignoreDuplicates: true },
    )
    .select("id");

  if (error) {
    // 23503 = foreign key: a song id that no longer exists (re-seed during the upload).
    return { status: "error", message: error.code === "23503" ? SONGS_CHANGED : SAVE_FAILED };
  }
  return { status: "ok", added: data.length };
}

/**
 * Records a finished upload (#20): the export end date (latest `ts` in the file) and how many new
 * plays it added, in `listening_imports`. Also ends the "waiting for your Spotify export" state
 * (#19). Doesn't revalidate /stats on purpose: the upload summary stays on screen until the user
 * opens their (now unlocked) stats.
 */
export async function finishSpotifyImport(input: {
  exportEndDate: unknown;
  playsImported: unknown;
}): Promise<FinishImportResult> {
  const { exportEndDate, playsImported } = input ?? {};
  const end = typeof exportEndDate === "string" ? Date.parse(exportEndDate) : NaN;
  if (!Number.isFinite(end) || end < EARLIEST_PLAY || end > Date.now() + 24 * 60 * 60 * 1000) {
    return { status: "error", message: BROKEN_PLAYS };
  }
  if (
    typeof playsImported !== "number" ||
    !Number.isSafeInteger(playsImported) ||
    playsImported < 0
  ) {
    return { status: "error", message: BROKEN_PLAYS };
  }

  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { error } = await supabase.from("listening_imports").insert({
    user_id: userId,
    export_end_date: new Date(end).toISOString(),
    plays_imported: playsImported,
  });
  if (error) return { status: "error", message: SOMETHING_WENT_WRONG };

  // Best effort: a leftover request only means the waiting card shows until "Stop waiting".
  await supabase.from("spotify_export_requests").delete().eq("user_id", userId);
  return { status: "ok" };
}

// ---------------------------------------------------------------------------------------------
// Last.fm (#22)
// ---------------------------------------------------------------------------------------------

export type LastfmSyncResult =
  | Exclude<SyncStepResult, { status: "error" }>
  | { status: "error"; reason: SyncFailure | "logged-out"; added: number };

/** One step of this user's Last.fm sync: max this long / this many pages per call. */
const SYNC_STEP_MS = 8_000;
const SYNC_STEP_PAGES = 20;

/**
 * Runs one Last.fm sync step for the logged-in user (#22): the browser calls it in a loop for the
 * full history import (with a progress bar), for "Sync now" and when /stats opens with stale
 * data. The sync itself uses the secret-key client (it needs the session key), always for the
 * user id from the session.
 */
export async function syncLastfm(): Promise<LastfmSyncResult> {
  const { userId } = await currentUser();
  if (!userId) return { status: "error", reason: "logged-out", added: 0 };
  return syncLastfmStep(createAdminClient(), userId, {
    deadline: Date.now() + SYNC_STEP_MS,
    maxPages: SYNC_STEP_PAGES,
  });
}

export type DisconnectLastfmResult = { status: "ok" } | { status: "error"; message: string };

/**
 * "Disconnect Last.fm" (#22): removes the connection (stops every sync) and then every Last.fm
 * play, with the user's own session (RLS: own rows only). Spotify file plays stay.
 */
export async function disconnectLastfm(): Promise<DisconnectLastfmResult> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { error: connectionError } = await supabase
    .from("lastfm_connections")
    .delete()
    .eq("user_id", userId);
  if (connectionError) return { status: "error", message: SOMETHING_WENT_WRONG };

  const { error: playsError } = await supabase
    .from("plays")
    .delete()
    .eq("user_id", userId)
    .eq("source", "lastfm");
  if (playsError) {
    return {
      status: "error",
      message: "Last.fm is disconnected, but removing its plays failed. Please try again.",
    };
  }

  revalidatePath("/stats");
  return { status: "ok" };
}
