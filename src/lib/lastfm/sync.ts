import { getSongs } from "@/lib/songs";
import { createSongMatcher } from "@/lib/stats/spotify-history";
import type { createAdminClient } from "@/lib/supabase/admin";

import { getRecentTracksPage, LastfmError, type LastfmErrorKind } from "./api";
import {
  collectScrobbles,
  type LastfmPlay,
  type RecentTracksPage,
  syncProgress,
} from "./recent-tracks";

/**
 * Last.fm sync (#22). Server only, with the secret-key client: callers must have checked who the
 * user is (the sync action uses the session's user id, the cron runs for every connection).
 *
 * A sync "run" covers a fixed window: from `synced_until` (minus `OVERLAP_MS`, so scrobbles that
 * reach Last.fm late from an offline phone are still picked up) up to `sync_window_to` (when the
 * run started). The first run has no `synced_until`, so it's the full history import. Pages are
 * read from the last (oldest) to the first (newest); after every step `sync_next_page` is saved,
 * so a run can stop anywhere and the next step (browser batch, "Sync now", the daily cron)
 * continues it. Plays that already exist are skipped by the `plays` unique key, so reading a page
 * twice never counts a play twice.
 *
 * Every state update is conditional on the run's window + page the step started from: if two
 * steps race (cron and browser), only one moves the cursor and the other just reports "more".
 */

/** Look back this far before `synced_until` at the start of a new run. */
export const OVERLAP_MS = 3 * 24 * 60 * 60 * 1000;

type AdminClient = ReturnType<typeof createAdminClient>;

export type SyncFailure = LastfmErrorKind | "failed";

export type SyncStepResult =
  /** The run isn't finished yet: call again. */
  | { status: "more"; added: number; progress: { done: number; total: number } | null }
  /** Up to date. `playsImported` = all Last.fm plays added since connecting. */
  | { status: "done"; added: number; playsImported: number; lastSyncedAt: string }
  | { status: "not-connected" }
  /** `session` = connect again; the rest = try again later. Progress made before it is kept. */
  | { status: "error"; reason: SyncFailure; added: number };

export type SyncOptions = {
  /** Epoch ms; no new page is fetched after this. */
  deadline: number;
  /** Max pages to read in this step. */
  maxPages: number;
  now?: () => number;
};

const CONNECTION_COLUMNS =
  "user_id, username, session_key, synced_until, sync_window_to, sync_next_page, sync_total_pages, sync_error, plays_imported";

async function loadSongs() {
  const songs = await getSongs();
  const matchSong = createSongMatcher(
    songs.map((song) => ({
      id: song.id,
      title: song.title,
      spotifyUri: song.spotifyUri,
      albumTitle: song.album.title,
    })),
  );
  const durations = new Map(songs.map((song) => [song.id, song.durationMs]));
  return { matchSong, durations };
}

async function savePlays(admin: AdminClient, userId: string, plays: LastfmPlay[]) {
  if (plays.length === 0) return 0;
  const { data, error } = await admin
    .from("plays")
    .upsert(
      plays.map((play) => ({
        user_id: userId,
        song_id: play.songId,
        played_at: play.playedAt,
        ms_played: play.msPlayed,
        skipped: null,
        source: "lastfm" as const,
        is_estimate: true,
      })),
      { onConflict: "user_id,source,song_id,played_at", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw new Error(`Saving Last.fm plays failed: ${error.message}`);
  return data.length;
}

/** Deletes every Last.fm play of a user (disconnect, or a connection that vanished mid-sync). */
export async function deleteLastfmPlays(admin: AdminClient, userId: string) {
  const { error } = await admin.from("plays").delete().eq("user_id", userId).eq("source", "lastfm");
  if (error) throw new Error(`Deleting Last.fm plays failed: ${error.message}`);
}

/** One sync step for one user. Never throws. */
export async function syncLastfmStep(
  admin: AdminClient,
  userId: string,
  options: SyncOptions,
): Promise<SyncStepResult> {
  const now = options.now ?? Date.now;
  let added = 0;
  try {
    const { data: conn, error } = await admin
      .from("lastfm_connections")
      .select(CONNECTION_COLUMNS)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { status: "error", reason: "failed", added };
    if (!conn) return { status: "not-connected" };
    if (conn.sync_error === "session_expired") return { status: "error", reason: "session", added };

    const from = conn.synced_until ? Date.parse(conn.synced_until) - OVERLAP_MS : null;
    let page = conn.sync_next_page;
    let windowTo = conn.sync_window_to;
    let firstPage: RecentTracksPage | null = null;

    // Start a new run: read page 1 to learn how many pages the window has.
    if (page === null || windowTo === null) {
      const startedAt = new Date(now()).toISOString();
      try {
        firstPage = await getRecentTracksPage({
          username: conn.username,
          sessionKey: conn.session_key,
          page: 1,
          from,
          to: Date.parse(startedAt),
        });
      } catch (cause) {
        return await fail(admin, userId, cause, added);
      }
      if (firstPage.totalPages === 0) {
        return await finishRun(
          admin,
          conn.user_id,
          startedAt,
          null,
          null,
          conn.plays_imported,
          0,
          now,
        );
      }
      const { data: started, error: startError } = await admin
        .from("lastfm_connections")
        .update({
          sync_window_to: startedAt,
          sync_next_page: firstPage.totalPages,
          sync_total_pages: firstPage.totalPages,
        })
        .eq("user_id", userId)
        .is("sync_next_page", null)
        .select("user_id");
      if (startError) return { status: "error", reason: "failed", added };
      if (started.length === 0) return await raced(admin, userId, added);
      page = firstPage.totalPages;
      windowTo = startedAt;
      // Only page 1 of this exact window can be reused below.
      if (page !== 1) firstPage = null;
    }

    const startPage = page;
    const { matchSong, durations } = await loadSongs();
    let pagesRead = 0;
    let failure: unknown = null;
    while (page >= 1 && pagesRead < options.maxPages && now() < options.deadline) {
      try {
        const data =
          page === 1 && firstPage
            ? firstPage
            : await getRecentTracksPage({
                username: conn.username,
                sessionKey: conn.session_key,
                page,
                from,
                to: Date.parse(windowTo),
              });
        const collected = collectScrobbles(data.scrobbles, matchSong, durations);
        added += await savePlays(admin, userId, collected.plays);
      } catch (cause) {
        failure = cause;
        break;
      }
      pagesRead++;
      page--;
    }

    if (page === 0) {
      return await finishRun(
        admin,
        userId,
        windowTo,
        windowTo,
        startPage,
        conn.plays_imported,
        added,
        now,
      );
    }

    const { data: moved, error: moveError } = await admin
      .from("lastfm_connections")
      .update({
        sync_next_page: page,
        plays_imported: conn.plays_imported + added,
        ...(failure ? {} : { sync_error: null }),
      })
      .eq("user_id", userId)
      .eq("sync_window_to", windowTo)
      .eq("sync_next_page", startPage)
      .select("user_id");
    if (moveError) return { status: "error", reason: "failed", added };
    if (moved.length === 0) return await raced(admin, userId, added);
    if (failure) return await fail(admin, userId, failure, added);
    return {
      status: "more",
      added,
      progress: syncProgress(page, conn.sync_total_pages ?? startPage),
    };
  } catch (cause) {
    console.error("Last.fm sync step failed", cause);
    return { status: "error", reason: "failed", added };
  }
}

/**
 * Closes a run: `synced_until` moves to the window's end. `expectedWindow`/`expectedPage` = the
 * run state the step started from (null when the run had no pages and never got stored).
 */
async function finishRun(
  admin: AdminClient,
  userId: string,
  windowTo: string,
  expectedWindow: string | null,
  expectedPage: number | null,
  playsImported: number,
  added: number,
  now: () => number,
): Promise<SyncStepResult> {
  const lastSyncedAt = new Date(now()).toISOString();
  let query = admin
    .from("lastfm_connections")
    .update({
      synced_until: windowTo,
      sync_window_to: null,
      sync_next_page: null,
      sync_total_pages: null,
      sync_error: null,
      last_synced_at: lastSyncedAt,
      plays_imported: playsImported + added,
    })
    .eq("user_id", userId);
  query =
    expectedWindow === null || expectedPage === null
      ? query.is("sync_next_page", null)
      : query.eq("sync_window_to", expectedWindow).eq("sync_next_page", expectedPage);
  const { data, error } = await query.select("user_id");
  if (error) return { status: "error", reason: "failed", added };
  if (data.length === 0) return await raced(admin, userId, added);
  return { status: "done", added, playsImported: playsImported + added, lastSyncedAt };
}

/**
 * The conditional update hit no row: another step moved the run on, or the user disconnected
 * while this step was saving plays. In the last case those plays must go too.
 */
async function raced(admin: AdminClient, userId: string, added: number): Promise<SyncStepResult> {
  const { data, error } = await admin
    .from("lastfm_connections")
    .select("user_id, sync_next_page, sync_total_pages")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { status: "error", reason: "failed", added };
  if (!data) {
    await deleteLastfmPlays(admin, userId);
    return { status: "not-connected" };
  }
  return {
    status: "more",
    added,
    progress: syncProgress(data.sync_next_page, data.sync_total_pages),
  };
}

async function fail(
  admin: AdminClient,
  userId: string,
  cause: unknown,
  added: number,
): Promise<SyncStepResult> {
  const reason: SyncFailure = cause instanceof LastfmError ? cause.kind : "failed";
  if (!(cause instanceof LastfmError)) console.error("Last.fm sync failed", cause);
  await admin
    .from("lastfm_connections")
    .update({ sync_error: reason === "session" ? "session_expired" : "failed" })
    .eq("user_id", userId);
  return { status: "error", reason, added };
}
