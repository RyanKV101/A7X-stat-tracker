import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import type { SiteSettings } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";

import type { CronRunStatus } from "@/lib/cron-runs";

/*
 * Loaders of the dev dashboard and audit log (#36). They read per request through dev_* functions
 * that only the owner and devs may call. Null = couldn't load. Read cookies, so render callers
 * inside <Suspense>.
 */

export type CronRun = {
  id: number;
  job: string;
  startedAt: string;
  finishedAt: string | null;
  status: CronRunStatus;
  summary: Record<string, number>;
  error: string | null;
};

export type DevDashboard = {
  generatedAt: string;
  users: { total: number; verified: number; suspended: number; last7Days: number };
  signupsPerDay: { day: string; count: number }[];
  spotify: { uploads: number; users: number; last7Days: number; lastUploadAt: string | null };
  plays: { total: number; spotifyFile: number; listenBrainz: number; other: number };
  listenBrainz: {
    connections: number;
    tokenInvalid: number;
    failed: number;
    waitingOnExport: number;
    neverSynced: number;
  };
  lastCronRun: CronRun | null;
  problems: {
    cronRuns: CronRun[];
    listenBrainz: {
      userId: string;
      username: string;
      listenBrainzUser: string;
      error: "token_invalid" | "failed";
      lastSyncedAt: string | null;
    }[];
    failedDeletes: {
      id: number;
      createdAt: string;
      targetUserId: string | null;
      targetUsername: string | null;
      details: Record<string, unknown>;
    }[];
  };
};

type Obj = Record<string, unknown>;

const obj = (value: unknown): Obj =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : {};
const num = (value: unknown): number => (typeof value === "number" ? value : 0);
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);
const list = (value: unknown): Obj[] => (Array.isArray(value) ? value.map(obj) : []);

const CRON_STATUSES: CronRunStatus[] = ["running", "ok", "partial", "error"];

function toCronRun(value: unknown): CronRun | null {
  const row = obj(value);
  const status = row.status as CronRunStatus;
  if (typeof row.id !== "number" || !CRON_STATUSES.includes(status)) return null;
  const summary: Record<string, number> = {};
  for (const [key, count] of Object.entries(obj(row.summary))) {
    if (typeof count === "number") summary[key] = count;
  }
  return {
    id: row.id,
    job: str(row.job) ?? "",
    startedAt: str(row.started_at) ?? "",
    finishedAt: str(row.finished_at),
    status,
    summary,
    error: str(row.error),
  };
}

/** Turns `dev_dashboard()`'s jsonb into a typed object (missing parts become zeros). */
export function toDevDashboard(value: unknown): DevDashboard | null {
  const data = obj(value);
  if (!str(data.generated_at)) return null;
  const users = obj(data.users);
  const spotify = obj(data.spotify);
  const plays = obj(data.plays);
  const lb = obj(data.listenbrainz);
  const problems = obj(data.problems);
  return {
    generatedAt: str(data.generated_at) ?? "",
    users: {
      total: num(users.total),
      verified: num(users.verified),
      suspended: num(users.suspended),
      last7Days: num(users.last_7_days),
    },
    signupsPerDay: list(data.signups_per_day).map((d) => ({
      day: str(d.day) ?? "",
      count: num(d.count),
    })),
    spotify: {
      uploads: num(spotify.uploads),
      users: num(spotify.users),
      last7Days: num(spotify.last_7_days),
      lastUploadAt: str(spotify.last_upload_at),
    },
    plays: {
      total: num(plays.total),
      spotifyFile: num(plays.spotify_file),
      listenBrainz: num(plays.listenbrainz),
      other: num(plays.other),
    },
    listenBrainz: {
      connections: num(lb.connections),
      tokenInvalid: num(lb.token_invalid),
      failed: num(lb.failed),
      waitingOnExport: num(lb.waiting_on_export),
      neverSynced: num(lb.never_synced),
    },
    lastCronRun: toCronRun(data.last_cron_run),
    problems: {
      cronRuns: list(problems.cron_runs)
        .map(toCronRun)
        .filter((run): run is CronRun => run !== null),
      listenBrainz: list(problems.listenbrainz).map((row) => ({
        userId: str(row.user_id) ?? "",
        username: str(row.username) ?? "",
        listenBrainzUser: str(row.listenbrainz_user) ?? "",
        error: row.error === "token_invalid" ? "token_invalid" : "failed",
        lastSyncedAt: str(row.last_synced_at),
      })),
      failedDeletes: list(problems.audit).map((row) => ({
        id: num(row.id),
        createdAt: str(row.created_at) ?? "",
        targetUserId: str(row.target_user_id),
        targetUsername: str(row.target_username),
        details: obj(row.details),
      })),
    },
  };
}

export const getDevDashboard = cache(async (): Promise<DevDashboard | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_dashboard");
    return error ? null : toDevDashboard(data);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});

// Audit log --------------------------------------------------------------------------------------

/** Entries per page of the audit log viewer. */
export const AUDIT_PAGE_SIZE = 50;

export type AuditEntry = {
  id: number;
  createdAt: string;
  action: string;
  actorId: string | null;
  actorUsername: string | null;
  targetUserId: string | null;
  targetUsername: string | null;
  details: Record<string, unknown>;
};

export type AuditFilters = { actor: string | null; action: string | null; user: string | null };

export type AuditPage = { entries: AuditEntry[]; nextBefore: number | null };

type AuditRow = {
  id: number;
  created_at: string;
  action: string;
  actor_id: string | null;
  actor_username: string | null;
  target_user_id: string | null;
  target_username: string | null;
  details: unknown;
};

/** One page of the audit log, newest first; `nextBefore` = where "Older entries" continues. */
export async function getAuditPage(
  filters: AuditFilters,
  before: number | null,
): Promise<AuditPage | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_audit_log_page", {
      ...(filters.actor ? { p_actor: filters.actor } : {}),
      ...(filters.action ? { p_action: filters.action } : {}),
      ...(filters.user ? { p_user: filters.user } : {}),
      ...(before ? { p_before: before } : {}),
      p_limit: AUDIT_PAGE_SIZE + 1,
    });
    if (error || !Array.isArray(data)) return null;
    const rows = data as unknown as AuditRow[];
    const entries = rows.slice(0, AUDIT_PAGE_SIZE).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      action: row.action,
      actorId: row.actor_id,
      actorUsername: row.actor_username,
      targetUserId: row.target_user_id,
      targetUsername: row.target_username,
      details: obj(row.details),
    }));
    return {
      entries,
      nextBefore: rows.length > AUDIT_PAGE_SIZE ? (entries.at(-1)?.id ?? null) : null,
    };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

export type AuditFilterChoices = {
  actors: { id: string; username: string | null }[];
  actions: string[];
};

/** Who and which actions occur in the log, for the filter menus. */
export async function getAuditFilterChoices(): Promise<AuditFilterChoices | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_audit_log_filters");
    if (error) return null;
    const value = obj(data);
    return {
      actors: list(value.actors)
        .filter((a) => typeof a.id === "string")
        .map((a) => ({ id: a.id as string, username: str(a.username) })),
      actions: Array.isArray(value.actions)
        ? value.actions.filter((a): a is string => typeof a === "string")
        : [],
    };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

// Site switches ----------------------------------------------------------------------------------

/** The settings row as it is in the database right now (not the public cache), for `/dev/site`. */
export async function getDevSiteSettings(): Promise<SiteSettings | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select(
        "signups_enabled, spotify_uploads_enabled, anniversaries_enabled, announcement_enabled, announcement_text, updated_at",
      )
      .maybeSingle();
    if (error || !data) return null;
    return {
      signupsEnabled: data.signups_enabled,
      spotifyUploadsEnabled: data.spotify_uploads_enabled,
      anniversariesEnabled: data.anniversaries_enabled,
      announcementEnabled: data.announcement_enabled,
      announcementText: data.announcement_text,
      updatedAt: data.updated_at,
    };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
