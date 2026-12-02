import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

import { deleteListenBrainzPlays, progressOf, type SyncProgress } from "./sync";

/** What /stats shows about a ListenBrainz connection (#22). Never includes the token. */
export type ListenBrainzStatus = {
  username: string;
  connectedAt: string;
  lastSyncedAt: string | null;
  /** The first import hasn't finished yet. */
  importing: boolean;
  /** The run in progress, null when none runs. */
  progress: SyncProgress | null;
  /** `token_invalid` = connect again; `failed` = the last sync attempt failed. */
  error: "token_invalid" | "failed" | null;
  playsImported: number;
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The user's ListenBrainz connection, read with their own session (RLS + column grants: the
 * token column isn't readable). Null when not connected; throws on a failed query.
 */
export async function getListenBrainzStatus(
  supabase: ServerClient,
  userId: string,
): Promise<ListenBrainzStatus | null> {
  const { data, error } = await supabase
    .from("listenbrainz_connections")
    .select(
      "username, created_at, last_synced_at, synced_until, sync_mode, sync_done, sync_total, export_status, export_progress, sync_error, plays_imported",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the ListenBrainz connection: ${error.message}`);
  if (!data) return null;
  return {
    username: data.username,
    connectedAt: data.created_at,
    lastSyncedAt: data.last_synced_at,
    importing: data.synced_until === null,
    progress: progressOf(data),
    error:
      data.sync_error === "token_invalid" || data.sync_error === "failed" ? data.sync_error : null,
    playsImported: data.plays_imported,
  };
}

/**
 * Stores a checked token. The same ListenBrainz account again (e.g. after "Reconnect" with a
 * new token) keeps the synced plays and continues where the sync was; another account starts
 * over: the old account's plays are deleted first.
 */
export async function saveListenBrainzConnection(
  userId: string,
  account: { username: string; token: string },
): Promise<void> {
  const admin = createAdminClient();
  const { data: existing, error } = await admin
    .from("listenbrainz_connections")
    .select("username")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the ListenBrainz connection: ${error.message}`);

  if (existing && existing.username.toLowerCase() === account.username.toLowerCase()) {
    const { error: updateError } = await admin
      .from("listenbrainz_connections")
      .update({ username: account.username, token: account.token, sync_error: null })
      .eq("user_id", userId);
    if (updateError) throw new Error(`Could not update the connection: ${updateError.message}`);
    return;
  }

  if (existing) {
    const { error: deleteError } = await admin
      .from("listenbrainz_connections")
      .delete()
      .eq("user_id", userId);
    if (deleteError) throw new Error(`Could not replace the connection: ${deleteError.message}`);
    await deleteListenBrainzPlays(admin, userId);
  }

  const { error: insertError } = await admin.from("listenbrainz_connections").insert({
    user_id: userId,
    username: account.username,
    token: account.token,
  });
  if (insertError) throw new Error(`Could not save the connection: ${insertError.message}`);
}
