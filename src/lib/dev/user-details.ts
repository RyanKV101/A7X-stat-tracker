import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/types/database.types";

import { toStaffRole, type StaffRole } from "./roles";

export type PlaySource = Database["public"]["Enums"]["play_source"];

export const PLAY_SOURCE_LABELS: Record<PlaySource, string> = {
  spotify_file: "Spotify file",
  listenbrainz: "ListenBrainz",
  lastfm: "Last.fm (old)",
};

export type DevPlaySummary = { source: PlaySource; count: number; first: string; last: string };

export type DevImport = {
  id: number;
  uploadedAt: string;
  exportEndDate: string;
  playsImported: number;
};

export type DevListenBrainz = {
  username: string;
  connectedAt: string;
  lastSyncedAt: string | null;
  syncedUntil: string | null;
  syncMode: "paged" | "export" | null;
  syncDone: number;
  syncTotal: number | null;
  exportId: number | null;
  exportStatus: string | null;
  exportProgress: string | null;
  exportMonth: string | null;
  syncError: "token_invalid" | "failed" | null;
  playsImported: number;
};

export type DevUserDetails = {
  email: string | null;
  pendingEmail: string | null;
  emailConfirmedAt: string | null;
  confirmationSentAt: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  /** In the future = suspended right now. */
  bannedUntil: string | null;
  sessions: number;
  role: StaffRole | null;
  suspension: {
    reason: string;
    /** Null = until lifted. */
    until: string | null;
    createdAt: string;
    createdBy: string | null;
  } | null;
  plays: DevPlaySummary[];
  importCount: number;
  imports: DevImport[];
  spotifyExportRequestedAt: string | null;
  listenBrainz: DevListenBrainz | null;
  lastfm: { username: string; lastSyncedAt: string | null } | null;
};

export type DevUserDetailsResult =
  { status: "ok"; details: DevUserDetails } | { status: "not-found" } | { status: "error" };

type JsonObject = { [key: string]: Json | undefined };

function obj(value: Json | undefined): JsonObject | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function str(value: Json | undefined): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
function num(value: Json | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
function list(value: Json | undefined): JsonObject[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): JsonObject[] => {
    const entry = obj(item);
    return entry ? [entry] : [];
  });
}

const SOURCES: readonly string[] = ["spotify_file", "listenbrainz", "lastfm"];

/** Maps the jsonb of `dev_user_details` (#34) to typed details. Exported for tests. */
export function toDevUserDetails(raw: Json): DevUserDetails | null {
  const row = obj(raw);
  if (!row) return null;
  const suspension = obj(row.suspension);
  const lb = obj(row.listenbrainz);
  const lastfm = obj(row.lastfm);
  return {
    email: str(row.email),
    pendingEmail: str(row.pending_email),
    emailConfirmedAt: str(row.email_confirmed_at),
    confirmationSentAt: str(row.confirmation_sent_at),
    createdAt: str(row.created_at) ?? "",
    lastSignInAt: str(row.last_sign_in_at),
    bannedUntil: str(row.banned_until),
    sessions: num(row.sessions),
    role: toStaffRole(row.role),
    suspension: suspension
      ? {
          reason: str(suspension.reason) ?? "",
          until: str(suspension.until),
          createdAt: str(suspension.created_at) ?? "",
          createdBy: str(suspension.created_by),
        }
      : null,
    plays: list(row.plays).flatMap((play) => {
      const source = str(play.source);
      return source && SOURCES.includes(source)
        ? [
            {
              source: source as PlaySource,
              count: num(play.count),
              first: str(play.first) ?? "",
              last: str(play.last) ?? "",
            },
          ]
        : [];
    }),
    importCount: num(row.import_count),
    imports: list(row.imports).map((item) => ({
      id: num(item.id),
      uploadedAt: str(item.uploaded_at) ?? "",
      exportEndDate: str(item.export_end_date) ?? "",
      playsImported: num(item.plays_imported),
    })),
    spotifyExportRequestedAt: str(row.spotify_export_requested_at),
    listenBrainz: lb
      ? {
          username: str(lb.username) ?? "",
          connectedAt: str(lb.created_at) ?? "",
          lastSyncedAt: str(lb.last_synced_at),
          syncedUntil: str(lb.synced_until),
          syncMode: lb.sync_mode === "paged" || lb.sync_mode === "export" ? lb.sync_mode : null,
          syncDone: num(lb.sync_done),
          syncTotal: typeof lb.sync_total === "number" ? lb.sync_total : null,
          exportId: typeof lb.export_id === "number" ? lb.export_id : null,
          exportStatus: str(lb.export_status),
          exportProgress: str(lb.export_progress),
          exportMonth: str(lb.export_month),
          syncError:
            lb.sync_error === "token_invalid" || lb.sync_error === "failed" ? lb.sync_error : null,
          playsImported: num(lb.plays_imported),
        }
      : null,
    lastfm: lastfm
      ? { username: str(lastfm.username) ?? "", lastSyncedAt: str(lastfm.last_synced_at) }
      : null,
  };
}

/** Whether `bannedUntil` is in the future (suspended right now). */
export function isSuspendedNow(bannedUntil: string | null, now = Date.now()): boolean {
  if (!bannedUntil) return false;
  const until = Date.parse(bannedUntil);
  return Number.isFinite(until) && until > now;
}

/**
 * Account and listening details of a user for the dev panel (#34), via `dev_user_details`. Owner
 * and devs only (the database refuses everyone else). Cached per request; reads cookies.
 */
export const getDevUserDetails = cache(async (userId: string): Promise<DevUserDetailsResult> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_user_details", { p_user_id: userId });
    if (error) return error.code === "P0002" ? { status: "not-found" } : { status: "error" };
    const details = toDevUserDetails(data);
    return details ? { status: "ok", details } : { status: "error" };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});
