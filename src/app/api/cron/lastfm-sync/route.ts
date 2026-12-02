import { timingSafeEqual } from "node:crypto";

import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { lastfmConfigured } from "@/lib/lastfm/api";
import { syncLastfmStep } from "@/lib/lastfm/sync";
import { createAdminClient } from "@/lib/supabase/admin";

/** Vercel stops the function after this many seconds. */
export const maxDuration = 60;
/** Stop starting new pages after this; leaves room to save the last one. */
const BUDGET_MS = 45_000;
/** Connections per run (the oldest synced first, see the index in the migration). */
const MAX_CONNECTIONS = 500;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily Last.fm sync (#22), called by Vercel Cron (`vercel.json`) with
 * `Authorization: Bearer $CRON_SECRET`. Syncs every connection that doesn't need a reconnect,
 * the ones that waited longest first, until the time budget runs out; whatever is left (a huge
 * first import, many users) continues on the next run or when the user opens /stats.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!lastfmConfigured()) {
    return NextResponse.json({ error: "Last.fm keys missing" }, { status: 500 });
  }

  const deadline = Date.now() + BUDGET_MS;
  const admin = createAdminClient();
  const { data: connections, error } = await admin
    .from("lastfm_connections")
    .select("user_id")
    .or("sync_error.is.null,sync_error.neq.session_expired")
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(MAX_CONNECTIONS);
  if (error) return NextResponse.json({ error: "could not load connections" }, { status: 500 });

  const summary = { users: connections.length, done: 0, unfinished: 0, failed: 0, added: 0 };
  for (const { user_id: userId } of connections) {
    if (Date.now() >= deadline) {
      summary.unfinished++;
      continue;
    }
    // Keep stepping this user until their run is done or the budget is gone.
    for (;;) {
      const result = await syncLastfmStep(admin, userId, { deadline, maxPages: 50 });
      if (result.status !== "not-connected") summary.added += result.added;
      if (result.status === "done") summary.done++;
      else if (result.status === "error") summary.failed++;
      else if (result.status === "more" && Date.now() < deadline) continue;
      else if (result.status === "more") summary.unfinished++;
      break;
    }
  }

  if (summary.added > 0) revalidatePath("/stats");
  return NextResponse.json(summary);
}
