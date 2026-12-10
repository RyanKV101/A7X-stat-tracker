"use server";

import {
  EARLIEST_PLAY,
  IMPORT_BATCH_SIZE,
  type ImportPlay,
  validateImportPlay,
} from "@/lib/stats/spotify-history";
import { ListenBrainzError, validateToken } from "@/lib/listenbrainz/api";
import { saveListenBrainzConnection } from "@/lib/listenbrainz/connection";
import { cleanListenBrainzToken } from "@/lib/listenbrainz/listens";
import {
  type SyncFailure,
  type SyncStepResult,
  syncListenBrainzStep,
} from "@/lib/listenbrainz/sync";
import { loadSiteSettings } from "@/lib/site-settings";
import { revalidateListeningPages } from "@/lib/stats/revalidate";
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

  revalidateListeningPages();
  return { status: "success" };
}

/** "I didn't request it": back to the unlock screen. */
export async function cancelSpotifyExportRequest(): Promise<ExportRequestState> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { error } = await supabase.from("spotify_export_requests").delete().eq("user_id", userId);
  if (error) return { status: "error", message: SOMETHING_WENT_WRONG };

  revalidateListeningPages();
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
/** Spotify uploads switched off in the dev panel (#36). */
const UPLOADS_PAUSED =
  "Spotify uploads are paused for now. Plays that were already saved are kept; please try again later.";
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

  if (!(await loadSiteSettings()).spotifyUploadsEnabled) {
    return { status: "error", message: UPLOADS_PAUSED };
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
    // 42501 = the insert policy refused it: uploads were switched off during the upload (#36).
    if (error.code === "42501") return { status: "error", message: UPLOADS_PAUSED };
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
  if (error) {
    return {
      status: "error",
      message: error.code === "42501" ? UPLOADS_PAUSED : SOMETHING_WENT_WRONG,
    };
  }

  // Best effort: a leftover request only means the waiting card shows until "Stop waiting".
  await supabase.from("spotify_export_requests").delete().eq("user_id", userId);
  return { status: "ok" };
}

// ---------------------------------------------------------------------------------------------
// ListenBrainz (#22)
// ---------------------------------------------------------------------------------------------

export type ConnectListenBrainzState = {
  status: "idle" | "success" | "error";
  message?: string;
};

/**
 * "Connect ListenBrainz" (#22): checks the pasted user token with ListenBrainz
 * (`validate-token` gives the account it belongs to) and stores it with the secret-key client.
 * The browser then starts the first import (`syncListenBrainz`).
 */
export async function connectListenBrainz(
  _previous: ConnectListenBrainzState,
  formData: FormData,
): Promise<ConnectListenBrainzState> {
  const token = cleanListenBrainzToken(formData.get("token"));
  if (!token) {
    return {
      status: "error",
      message:
        "That doesn't look like a ListenBrainz user token. Copy it again from your settings.",
    };
  }
  const { userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  let account: { username: string } | null;
  try {
    account = await validateToken(token);
  } catch (error) {
    const busy = error instanceof ListenBrainzError && error.kind === "rate-limited";
    return {
      status: "error",
      message: busy
        ? "ListenBrainz asked us to slow down. Try again in a minute."
        : "We couldn't reach ListenBrainz. Please try again in a moment.",
    };
  }
  if (!account) {
    return {
      status: "error",
      message:
        "ListenBrainz doesn't know this token. Copy it again from your settings (it changes when you reset it).",
    };
  }

  try {
    await saveListenBrainzConnection(userId, { username: account.username, token });
  } catch (error) {
    console.error("Saving the ListenBrainz connection failed", error);
    return { status: "error", message: SOMETHING_WENT_WRONG };
  }
  revalidateListeningPages();
  return { status: "success" };
}

export type ListenBrainzSyncResult =
  | Exclude<SyncStepResult, { status: "error" }>
  | { status: "error"; reason: SyncFailure | "logged-out"; added: number };

/** One step: max this long / this many pages per call (an export file always finishes). */
const SYNC_STEP_MS = 10_000;
const SYNC_STEP_PAGES = 8;

/**
 * Runs one ListenBrainz sync step for the logged-in user (#22): the browser calls it in a loop
 * for the first import (progress bar; every 30 s while ListenBrainz prepares an export), for
 * "Sync now" and when /stats opens with stale data. Uses the secret-key client (it needs the
 * token), always for the user id from the session.
 */
export async function syncListenBrainz(): Promise<ListenBrainzSyncResult> {
  const { userId } = await currentUser();
  if (!userId) return { status: "error", reason: "logged-out", added: 0 };
  return syncListenBrainzStep(createAdminClient(), userId, {
    deadline: Date.now() + SYNC_STEP_MS,
    maxPages: SYNC_STEP_PAGES,
  });
}

export type DisconnectListenBrainzResult = { status: "ok" } | { status: "error"; message: string };

/**
 * "Disconnect ListenBrainz" (#22): removes the connection (stops every sync, forgets the token)
 * and then every ListenBrainz play, with the user's own session (RLS: own rows only). Spotify
 * file plays stay.
 */
export async function disconnectListenBrainz(): Promise<DisconnectListenBrainzResult> {
  const { supabase, userId } = await currentUser();
  if (!userId) return { status: "error", message: NOT_LOGGED_IN };

  const { error: connectionError } = await supabase
    .from("listenbrainz_connections")
    .delete()
    .eq("user_id", userId);
  if (connectionError) return { status: "error", message: SOMETHING_WENT_WRONG };

  const { error: playsError } = await supabase
    .from("plays")
    .delete()
    .eq("user_id", userId)
    .eq("source", "listenbrainz");
  if (playsError) {
    return {
      status: "error",
      message: "ListenBrainz is disconnected, but removing its plays failed. Please try again.",
    };
  }

  revalidateListeningPages();
  return { status: "ok" };
}
