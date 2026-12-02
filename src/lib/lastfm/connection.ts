import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

import { syncProgress } from "./recent-tracks";
import { deleteLastfmPlays } from "./sync";

/** What /stats shows about a Last.fm connection (#22). Never includes the session key. */
export type LastfmStatus = {
  username: string;
  connectedAt: string;
  lastSyncedAt: string | null;
  /** The first run (full history import) hasn't finished yet. */
  importing: boolean;
  /** Pages done / total of the run in progress, null when none runs. */
  progress: { done: number; total: number } | null;
  /** `session_expired` = connect again; `failed` = the last sync attempt failed. */
  error: "session_expired" | "failed" | null;
  playsImported: number;
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The user's Last.fm connection, read with their own session (RLS + column grants: the session
 * key column isn't readable). Null when not connected; throws on a failed query.
 */
export async function getLastfmStatus(
  supabase: ServerClient,
  userId: string,
): Promise<LastfmStatus | null> {
  const { data, error } = await supabase
    .from("lastfm_connections")
    .select(
      "username, created_at, last_synced_at, synced_until, sync_next_page, sync_total_pages, sync_error, plays_imported",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the Last.fm connection: ${error.message}`);
  if (!data) return null;
  return {
    username: data.username,
    connectedAt: data.created_at,
    lastSyncedAt: data.last_synced_at,
    importing: data.synced_until === null,
    progress: syncProgress(data.sync_next_page, data.sync_total_pages),
    error:
      data.sync_error === "session_expired" || data.sync_error === "failed"
        ? data.sync_error
        : null,
    playsImported: data.plays_imported,
  };
}

/**
 * Stores a fresh session after the Last.fm callback. Connecting the same Last.fm account again
 * (e.g. after "Reconnect") keeps the synced plays and continues where the sync was; another
 * Last.fm account starts over: the old account's plays are deleted first.
 */
export async function saveLastfmConnection(
  userId: string,
  session: { username: string; key: string },
): Promise<void> {
  const admin = createAdminClient();
  const { data: existing, error } = await admin
    .from("lastfm_connections")
    .select("username")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the Last.fm connection: ${error.message}`);

  if (existing && existing.username.toLowerCase() === session.username.toLowerCase()) {
    const { error: updateError } = await admin
      .from("lastfm_connections")
      .update({ username: session.username, session_key: session.key, sync_error: null })
      .eq("user_id", userId);
    if (updateError)
      throw new Error(`Could not update the Last.fm connection: ${updateError.message}`);
    return;
  }

  if (existing) {
    const { error: deleteError } = await admin
      .from("lastfm_connections")
      .delete()
      .eq("user_id", userId);
    if (deleteError)
      throw new Error(`Could not replace the Last.fm connection: ${deleteError.message}`);
    await deleteLastfmPlays(admin, userId);
  }

  const { error: insertError } = await admin.from("lastfm_connections").insert({
    user_id: userId,
    username: session.username,
    session_key: session.key,
  });
  if (insertError) throw new Error(`Could not save the Last.fm connection: ${insertError.message}`);
}
