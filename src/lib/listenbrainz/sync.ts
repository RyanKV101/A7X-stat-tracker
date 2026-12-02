import { getSongs } from "@/lib/songs";
import { createSongMatcher } from "@/lib/stats/spotify-history";
import { listZipEntries, readZipEntryText } from "@/lib/stats/zip";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database.types";

import {
  createExport,
  deleteExport,
  downloadExport,
  getExport,
  getListenCount,
  getListensBefore,
  type ListenBrainzErrorKind,
  ListenBrainzError,
  listExports,
} from "./api";
import {
  collectListens,
  exportMonth,
  type Listen,
  LISTENS_PAGE_SIZE,
  PAGED_IMPORT_LIMIT,
  parseListensJsonl,
} from "./listens";

/**
 * ListenBrainz sync (#22). Server only, with the secret-key client: callers must have checked who
 * the user is (the sync action uses the session's user id, the cron runs for every connection).
 *
 * Every call is one "step"; the state lives in `listenbrainz_connections`, so a step can stop
 * anywhere and the next one (browser loop, "Sync now", the daily cron) continues.
 *
 * - First import, up to 10,000 listens: `paged` run over everything up to now.
 * - First import, more than that: ListenBrainz asks apps to use its export API. We request (or
 *   reuse) a full export, check back until it's ready ("waiting"), download the ZIP and import it
 *   month file by month file (`export_month`). `synced_until` then becomes the time the export
 *   was requested, and the next step picks up everything after that with a `paged` run.
 * - Every later sync: `paged` run from `synced_until` minus `OVERLAP_MS` (listens can reach
 *   ListenBrainz late) up to the time the run started.
 * A `paged` run walks back from `sync_window_to` with `max_ts` (`sync_cursor`), 1,000 listens per
 * call, until it reaches `sync_window_from`. Plays that already exist are skipped by the `plays`
 * unique key, so reading a listen twice never counts it twice.
 *
 * State updates are conditional on the state the step started from: if two steps race (cron and
 * browser), only one moves on and the other reports "more".
 */

export const OVERLAP_MS = 3 * 24 * 60 * 60 * 1000;

type AdminClient = ReturnType<typeof createAdminClient>;
type Connection = Database["public"]["Tables"]["listenbrainz_connections"]["Row"];
type ConnectionUpdate = Database["public"]["Tables"]["listenbrainz_connections"]["Update"];

export type SyncFailure = ListenBrainzErrorKind | "failed";

export type SyncProgress =
  /** Paged first import: listens read so far out of the account's total. */
  | { phase: "importing"; done: number; total: number | null }
  /** ListenBrainz is still preparing the export; `note` = its own progress text. */
  | { phase: "preparing"; note: string | null }
  /** Importing the downloaded export: listens read so far out of the total. */
  | { phase: "importing-export"; done: number; total: number | null }
  /** A later sync (new listens only). */
  | { phase: "syncing" };

export type SyncStepResult =
  /** Not finished: call again right away. */
  | { status: "more"; added: number; progress: SyncProgress }
  /** ListenBrainz is preparing the export: call again in a while (30 s or more). */
  | { status: "waiting"; added: number; progress: SyncProgress }
  /** Up to date. `playsImported` = all ListenBrainz plays added since connecting. */
  | { status: "done"; added: number; playsImported: number; lastSyncedAt: string }
  | { status: "not-connected" }
  /** `token` = connect again; the rest = try again later. Progress made before it is kept. */
  | { status: "error"; reason: SyncFailure; added: number };

export type SyncOptions = {
  /** Epoch ms; no new ListenBrainz call is started after this (one export file always is). */
  deadline: number;
  /** Max listens pages to read in this step. */
  maxPages: number;
  now?: () => number;
};

const IDLE: ConnectionUpdate = {
  sync_mode: null,
  sync_window_from: null,
  sync_window_to: null,
  sync_cursor: null,
  sync_total: null,
  sync_done: 0,
  export_id: null,
  export_status: null,
  export_progress: null,
  export_month: null,
};

/** Current progress from a stored connection (for the status card). */
export function progressOf(
  conn: Pick<
    Connection,
    "sync_mode" | "synced_until" | "sync_done" | "sync_total" | "export_status" | "export_progress"
  >,
): SyncProgress | null {
  if (conn.sync_mode === "export") {
    return conn.export_status === "completed"
      ? { phase: "importing-export", done: conn.sync_done, total: conn.sync_total }
      : { phase: "preparing", note: conn.export_progress };
  }
  if (conn.sync_mode === "paged") {
    return conn.synced_until === null
      ? { phase: "importing", done: conn.sync_done, total: conn.sync_total }
      : { phase: "syncing" };
  }
  return null;
}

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

type Songs = Awaited<ReturnType<typeof loadSongs>>;

async function savePlays(admin: AdminClient, userId: string, listens: Listen[], songs: Songs) {
  const { plays } = collectListens(listens, songs.matchSong, songs.durations);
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
        source: "listenbrainz" as const,
        is_estimate: true,
      })),
      { onConflict: "user_id,source,song_id,played_at", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw new Error(`Saving ListenBrainz plays failed: ${error.message}`);
  return data.length;
}

/** Deletes every ListenBrainz play of a user (disconnect, another account, vanished mid-sync). */
export async function deleteListenBrainzPlays(admin: AdminClient, userId: string) {
  const { error } = await admin
    .from("plays")
    .delete()
    .eq("user_id", userId)
    .eq("source", "listenbrainz");
  if (error) throw new Error(`Deleting ListenBrainz plays failed: ${error.message}`);
}

/** One sync step for one user. Never throws. */
export async function syncListenBrainzStep(
  admin: AdminClient,
  userId: string,
  options: SyncOptions,
): Promise<SyncStepResult> {
  const now = options.now ?? Date.now;
  try {
    const { data: conn, error } = await admin
      .from("listenbrainz_connections")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { status: "error", reason: "failed", added: 0 };
    if (!conn) return { status: "not-connected" };
    if (conn.sync_error === "token_invalid") return { status: "error", reason: "token", added: 0 };

    const step = new Step(admin, conn, options, now);
    if (conn.sync_mode === null) return await step.start();
    if (conn.sync_mode === "export") return await step.runExport();
    return await step.runPaged();
  } catch (cause) {
    console.error("ListenBrainz sync step failed", cause);
    return { status: "error", reason: "failed", added: 0 };
  }
}

class Step {
  private added = 0;

  constructor(
    private readonly admin: AdminClient,
    private conn: Connection,
    private readonly options: SyncOptions,
    private readonly now: () => number,
  ) {}

  private get userId() {
    return this.conn.user_id;
  }

  /** Conditional update: only when the row still has `expected` values. */
  private async update(changes: ConnectionUpdate, expected: Partial<Connection>) {
    let query = this.admin
      .from("listenbrainz_connections")
      .update(changes)
      .eq("user_id", this.userId);
    for (const [column, value] of Object.entries(expected)) {
      query =
        value === null
          ? query.is(column as keyof Connection & string, null)
          : query.eq(column as keyof Connection & string, value as string | number);
    }
    const { data, error } = await query.select("*");
    if (error) throw new Error(`Updating the ListenBrainz connection failed: ${error.message}`);
    if (data.length === 1) this.conn = data[0];
    return data.length === 1;
  }

  /** Starts a run: export or paged first import, or a paged sync of new listens. */
  async start(): Promise<SyncStepResult> {
    const startedAt = new Date(this.now()).toISOString();
    try {
      if (this.conn.synced_until === null) {
        const count = await getListenCount(this.conn.username, this.conn.token);
        if (count > PAGED_IMPORT_LIMIT) return await this.startExport(count);
        if (
          !(await this.update(
            {
              ...IDLE,
              sync_mode: "paged",
              sync_window_to: startedAt,
              sync_cursor: cursorAfter(startedAt),
              sync_total: count,
            },
            { sync_mode: null },
          ))
        ) {
          return await this.raced();
        }
      } else {
        const from = new Date(Date.parse(this.conn.synced_until) - OVERLAP_MS).toISOString();
        if (
          !(await this.update(
            {
              ...IDLE,
              sync_mode: "paged",
              sync_window_from: from,
              sync_window_to: startedAt,
              sync_cursor: cursorAfter(startedAt),
            },
            { sync_mode: null },
          ))
        ) {
          return await this.raced();
        }
      }
    } catch (cause) {
      return await this.fail(cause);
    }
    return this.runPaged();
  }

  private async startExport(total: number): Promise<SyncStepResult> {
    const { token } = this.conn;
    const soon = this.now() + 60 * 60 * 1000;
    const existing = (await listExports(token)).find(
      (item) =>
        !item.ranged &&
        (item.status === "waiting" ||
          item.status === "in_progress" ||
          (item.status === "completed" &&
            (!item.availableUntil || Date.parse(item.availableUntil) > soon))),
    );
    const item = existing ?? (await createExport(token));
    const started = await this.update(
      {
        ...IDLE,
        sync_mode: "export",
        sync_total: total,
        export_id: item.id,
        export_status: item.status,
        export_progress: item.progress,
      },
      { sync_mode: null },
    );
    if (!started) return await this.raced();
    return item.status === "completed"
      ? this.runExport()
      : { status: "waiting", added: 0, progress: { phase: "preparing", note: item.progress } };
  }

  /** Reads listens pages back from `sync_cursor` until the window's start or the deadline. */
  async runPaged(): Promise<SyncStepResult> {
    const { sync_cursor: startCursor, sync_window_to: windowTo } = this.conn;
    if (startCursor === null || windowTo === null) return this.resetRun();
    const fromSeconds = this.conn.sync_window_from
      ? Math.floor(Date.parse(this.conn.sync_window_from) / 1000)
      : 0;
    const songs = await loadSongs();
    let cursor = startCursor;
    let done = this.conn.sync_done;
    let finished = false;
    let failure: unknown = null;
    let pages = 0;

    while (pages < this.options.maxPages && this.now() < this.options.deadline) {
      try {
        const page = await getListensBefore(this.conn.username, this.conn.token, cursor);
        pages++;
        const inWindow = page.listens.filter((listen) => listen.listenedAt > fromSeconds);
        this.added += await savePlays(this.admin, this.userId, inWindow, songs);
        done += inWindow.length;
        if (
          page.returned < LISTENS_PAGE_SIZE ||
          page.oldest === null ||
          page.oldest <= fromSeconds
        ) {
          finished = true;
          break;
        }
        // `max_ts` excludes itself: +1 re-reads the oldest second, so listens sharing that
        // second with the page's last one aren't skipped. No progress (1,000+ listens in one
        // second) -> move past it.
        cursor = page.oldest + 1 < cursor ? page.oldest + 1 : page.oldest;
      } catch (cause) {
        failure = cause;
        break;
      }
    }

    const expected = { sync_mode: "paged", sync_cursor: startCursor, sync_window_to: windowTo };
    if (finished) return this.finish(windowTo, expected);
    const saved = await this.update(
      {
        sync_cursor: cursor,
        sync_done: done,
        plays_imported: this.conn.plays_imported + this.added,
        ...(failure ? {} : { sync_error: null }),
      },
      expected,
    );
    if (!saved) return this.raced();
    if (failure) return this.fail(failure);
    return {
      status: "more",
      added: this.added,
      progress: progressOf(this.conn) ?? { phase: "syncing" },
    };
  }

  /** Export run: check on the export, then import its month files. */
  async runExport(): Promise<SyncStepResult> {
    const { export_id: exportId, token } = this.conn;
    if (exportId === null) return this.resetRun();
    try {
      const item = await getExport(token, exportId);
      if (!item) return await this.resetRun();
      if (item.status === "failed") {
        await deleteExport(token, exportId);
        await this.update({ ...IDLE, sync_error: "failed" }, { export_id: exportId });
        return { status: "error", reason: "unavailable", added: 0 };
      }
      if (item.status !== "completed") {
        await this.update(
          { export_status: item.status, export_progress: item.progress },
          { export_id: exportId },
        );
        return {
          status: "waiting",
          added: 0,
          progress: { phase: "preparing", note: item.progress },
        };
      }

      const zip = await downloadExport(token, exportId);
      const files = (await listZipEntries(zip))
        .map((entry) => ({ entry, month: exportMonth(entry.name) }))
        .filter((file): file is typeof file & { month: string } => file.month !== null)
        .sort((a, b) => a.month.localeCompare(b.month));
      const startMonth = this.conn.export_month;
      const todo = files.filter((file) => startMonth === null || file.month > startMonth);
      const songs = await loadSongs();
      let month = startMonth;
      let done = this.conn.sync_done;
      for (const [index, file] of todo.entries()) {
        if (index > 0 && this.now() >= this.options.deadline) break;
        const listens = parseListensJsonl(await readZipEntryText(zip, file.entry));
        this.added += await savePlays(this.admin, this.userId, listens, songs);
        done += listens.length;
        month = file.month;
      }

      const expected = { export_id: exportId, export_month: startMonth };
      if (month === (files.at(-1)?.month ?? startMonth)) {
        await deleteExport(token, exportId);
        // Everything ListenBrainz had when the export was requested is in; the next (paged) run
        // picks up what came after, with the usual overlap.
        const until = item.created ?? new Date(this.now()).toISOString();
        return this.finish(until, expected);
      }
      const saved = await this.update(
        {
          export_status: "completed",
          export_progress: item.progress,
          export_month: month,
          sync_done: done,
          plays_imported: this.conn.plays_imported + this.added,
          sync_error: null,
        },
        expected,
      );
      if (!saved) return this.raced();
      return {
        status: "more",
        added: this.added,
        progress: progressOf(this.conn) ?? { phase: "syncing" },
      };
    } catch (cause) {
      if (this.added > 0) {
        await this.update(
          { plays_imported: this.conn.plays_imported + this.added },
          {
            export_id: exportId,
          },
        );
      }
      return this.fail(cause);
    }
  }

  /** Closes a run: everything up to `until` is in. */
  private async finish(until: string, expected: Partial<Connection>): Promise<SyncStepResult> {
    const lastSyncedAt = new Date(this.now()).toISOString();
    const playsImported = this.conn.plays_imported + this.added;
    const saved = await this.update(
      {
        ...IDLE,
        synced_until: until,
        last_synced_at: lastSyncedAt,
        sync_error: null,
        plays_imported: playsImported,
      },
      expected,
    );
    if (!saved) return this.raced();
    // An export only reaches the moment it was requested: go on with a paged run right away.
    if (expected.export_id !== undefined) {
      return { status: "more", added: this.added, progress: { phase: "syncing" } };
    }
    return { status: "done", added: this.added, playsImported, lastSyncedAt };
  }

  /** A run without its state (export gone, broken row): start over on the next step. */
  private async resetRun(): Promise<SyncStepResult> {
    await this.update({ ...IDLE }, { sync_mode: this.conn.sync_mode });
    return { status: "more", added: this.added, progress: { phase: "syncing" } };
  }

  /**
   * The conditional update hit no row: another step moved on, or the user disconnected while
   * this step was saving plays. In the last case those plays must go too.
   */
  private async raced(): Promise<SyncStepResult> {
    const { data, error } = await this.admin
      .from("listenbrainz_connections")
      .select("*")
      .eq("user_id", this.userId)
      .maybeSingle();
    if (error) return { status: "error", reason: "failed", added: this.added };
    if (!data) {
      await deleteListenBrainzPlays(this.admin, this.userId);
      return { status: "not-connected" };
    }
    return {
      status: "more",
      added: this.added,
      progress: progressOf(data) ?? { phase: "syncing" },
    };
  }

  private async fail(cause: unknown): Promise<SyncStepResult> {
    const reason: SyncFailure = cause instanceof ListenBrainzError ? cause.kind : "failed";
    if (!(cause instanceof ListenBrainzError)) console.error("ListenBrainz sync failed", cause);
    await this.admin
      .from("listenbrainz_connections")
      .update({ sync_error: reason === "token" ? "token_invalid" : "failed" })
      .eq("user_id", this.userId);
    return { status: "error", reason, added: this.added };
  }
}

/** `max_ts` that includes everything up to and including `iso`. */
function cursorAfter(iso: string): number {
  return Math.floor(Date.parse(iso) / 1000) + 1;
}
