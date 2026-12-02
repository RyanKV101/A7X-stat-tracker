-- #22 Connect my Last.fm account: sync state on `lastfm_connections`, and the session key kept
-- out of the browser's reach.
--
-- How a sync works (src/lib/lastfm/sync.ts): every sync "run" reads `user.getRecentTracks` for a
-- fixed window (`synced_until` minus a small overlap, up to `sync_window_to`), page by page from
-- the oldest page to the newest, so a run can stop at any page and resume later (browser batches,
-- the daily cron). `sync_next_page` is the next page to read; null = no run in progress. When the
-- last page is done, `synced_until` moves to `sync_window_to`. The first run (synced_until null)
-- is the full history import.
--
-- Writes only happen on the server, after it checked who the user is (connect callback, sync
-- action, cron), with the secret key. So `authenticated` loses insert/update on this table and
-- can't read `session_key` (column privileges): a user can't point their connection at someone
-- else's Last.fm account or fake their sync state, and the key never reaches the browser.
-- Users can still read the other columns (status on /stats) and delete their row (disconnect).
--
-- Only touches a table the code on `main` doesn't use, so it's safe to push before the release.

alter table public.lastfm_connections
  add column synced_until timestamptz,
  add column sync_window_to timestamptz,
  add column sync_next_page integer check (sync_next_page >= 1),
  add column sync_total_pages integer check (sync_total_pages >= 0),
  add column sync_error text check (sync_error in ('session_expired', 'failed')),
  add column plays_imported integer not null default 0 check (plays_imported >= 0),
  add constraint lastfm_connections_username_format
    check (char_length(username) between 1 and 64 and username !~ '[[:cntrl:][:space:]]'),
  add constraint lastfm_connections_sync_run
    check ((sync_next_page is null) = (sync_window_to is null));

drop policy "Users can add their own Last.fm connection" on public.lastfm_connections;
drop policy "Users can update their own Last.fm connection" on public.lastfm_connections;

revoke select, insert, update on public.lastfm_connections from authenticated;
grant select (
  user_id,
  username,
  last_synced_at,
  created_at,
  synced_until,
  sync_window_to,
  sync_next_page,
  sync_total_pages,
  sync_error,
  plays_imported
) on public.lastfm_connections to authenticated;
-- delete (disconnect) stays granted from #8; service_role keeps all.

-- The daily cron picks the connections that waited longest first.
create index lastfm_connections_last_synced_idx
  on public.lastfm_connections (last_synced_at nulls first);
