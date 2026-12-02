-- #22 Connect my ListenBrainz account (replaces Last.fm: since 1 December 2026 every Last.fm API
-- key needs a paid Last.fm Pro subscription).
--
-- Fans connect with their ListenBrainz user token (listenbrainz.org/settings). The token proves
-- the account is theirs and is needed for the export API (full history of big accounts). It is
-- stored here and only the server can read it: `authenticated` gets column-level select on
-- everything except `token`, plus delete (disconnect). All writes go through the server with the
-- secret key (connect action, sync action, daily cron).
--
-- Sync state (src/lib/listenbrainz/sync.ts): a run is either
-- - `paged`: listens endpoint (newest first, max 1,000 per call) walking back from
--   `sync_window_to` to `sync_window_from` with `sync_cursor` = the next `max_ts` (Unix seconds);
--   used for histories up to 10,000 listens and for every later sync, or
-- - `export`: ListenBrainz's export API for bigger first imports: `export_id` is the requested
--   export, `export_status`/`export_progress` mirror ListenBrainz, `export_month` = the last
--   `listens/<year>/<month>.jsonl` file imported (`YYYY/MM`).
-- `synced_until` = everything up to this time is imported (null = first import not done).
--
-- `lastfm_connections` (#22's first, Last.fm version) stays for now: the code on `main` still
-- reads it. Drop it in a migration after this change is released.

alter type public.play_source add value if not exists 'listenbrainz';

create table public.listenbrainz_connections (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  username text not null
    check (char_length(username) between 1 and 64 and username !~ '[[:cntrl:]]'),
  token text not null check (char_length(token) between 1 and 128),
  created_at timestamptz not null default now(),
  last_synced_at timestamptz,
  synced_until timestamptz,
  sync_mode text check (sync_mode in ('paged', 'export')),
  sync_window_from timestamptz,
  sync_window_to timestamptz,
  sync_cursor bigint check (sync_cursor > 0),
  sync_total integer check (sync_total >= 0),
  sync_done integer not null default 0 check (sync_done >= 0),
  export_id bigint,
  export_status text check (export_status in ('waiting', 'in_progress', 'completed', 'failed')),
  export_progress text check (char_length(export_progress) <= 200),
  export_month text check (export_month ~ '^[0-9]{4}/[0-9]{2}$'),
  sync_error text check (sync_error in ('token_invalid', 'failed')),
  plays_imported integer not null default 0 check (plays_imported >= 0),
  constraint listenbrainz_connections_paged_run check (
    sync_mode is distinct from 'paged' or (sync_window_to is not null and sync_cursor is not null)
  ),
  constraint listenbrainz_connections_export_run check (
    sync_mode is distinct from 'export' or export_id is not null
  )
);

alter table public.listenbrainz_connections enable row level security;

create policy "Users can view their own ListenBrainz connection"
  on public.listenbrainz_connections for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can remove their own ListenBrainz connection"
  on public.listenbrainz_connections for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- The hosted project doesn't auto-grant new tables (#8). No insert/update and no `token` for
-- users; new columns must be added to this list.
grant select (
  user_id,
  username,
  created_at,
  last_synced_at,
  synced_until,
  sync_mode,
  sync_window_from,
  sync_window_to,
  sync_cursor,
  sync_total,
  sync_done,
  export_id,
  export_status,
  export_progress,
  export_month,
  sync_error,
  plays_imported
) on public.listenbrainz_connections to authenticated;
grant delete on public.listenbrainz_connections to authenticated;
grant all on public.listenbrainz_connections to service_role;

-- The daily cron picks the connections that waited longest first.
create index listenbrainz_connections_last_synced_idx
  on public.listenbrainz_connections (last_synced_at nulls first);
