import { timingSafeEqual } from "node:crypto";

import { type NextRequest, NextResponse } from "next/server";

import { finishCronRun, startCronRun } from "@/lib/cron-runs";
import { syncListenBrainzStep } from "@/lib/listenbrainz/sync";
import { revalidateListeningPages } from "@/lib/stats/revalidate";
import { createAdminClient } from "@/lib/supabase/admin";

/** Vercel stops the function after this many seconds. */
export const maxDuration = 300;
/** Stop starting new work after this; leaves room to finish an export file. */
const BUDGET_MS = 240_000;
/** Connections per run (the oldest synced first, see the index in the migration). */
const MAX_CONNECTIONS = 500;
/** Name of this job in `cron_runs` (#36). */
const JOB = "listenbrainz-sync";

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily ListenBrainz sync (#22), called by Vercel Cron (`vercel.json`) with
 * `Authorization: Bearer $CRON_SECRET`. Syncs every connection whose token still works, the ones
 * that waited longest first, until the time budget runs out. Exports that ListenBrainz is still
 * preparing are checked once and left for the next run (or for when the user opens /stats).
 * Every run is recorded in `cron_runs` (#36) for the dev dashboard: `ok`, `partial` (some users
 * failed or didn't get their turn) or `error`.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const deadline = Date.now() + BUDGET_MS;
  const admin = createAdminClient();
  const runId = await startCronRun(admin, JOB);
  try {
    return await syncAll(admin, runId, deadline);
  } catch (error) {
    await finishCronRun(admin, runId, {
      status: "error",
      error: error instanceof Error ? error.message : "unknown error",
    });
    throw error;
  }
}

async function syncAll(
  admin: ReturnType<typeof createAdminClient>,
  runId: number | null,
  deadline: number,
) {
  const { data: connections, error } = await admin
    .from("listenbrainz_connections")
    .select("user_id")
    .or("sync_error.is.null,sync_error.neq.token_invalid")
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(MAX_CONNECTIONS);
  if (error) {
    await finishCronRun(admin, runId, {
      status: "error",
      error: `could not load connections: ${error.message}`,
    });
    return NextResponse.json({ error: "could not load connections" }, { status: 500 });
  }

  const summary = {
    users: connections.length,
    done: 0,
    waiting: 0,
    unfinished: 0,
    failed: 0,
    added: 0,
  };
  for (const { user_id: userId } of connections) {
    if (Date.now() >= deadline) {
      summary.unfinished++;
      continue;
    }
    // Keep stepping this user until their run is done, waits on an export, or time is up.
    for (;;) {
      const result = await syncListenBrainzStep(admin, userId, { deadline, maxPages: 50 });
      if (result.status !== "not-connected") summary.added += result.added;
      if (result.status === "more" && Date.now() < deadline) continue;
      if (result.status === "done") summary.done++;
      else if (result.status === "waiting") summary.waiting++;
      else if (result.status === "error") summary.failed++;
      else if (result.status === "more") summary.unfinished++;
      break;
    }
  }

  if (summary.added > 0) revalidateListeningPages();
  await finishCronRun(admin, runId, {
    status: summary.failed > 0 || summary.unfinished > 0 ? "partial" : "ok",
    summary,
  });
  return NextResponse.json(summary);
}
