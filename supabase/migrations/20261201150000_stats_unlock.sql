-- #19 Unlock my stats page: remember that someone asked Spotify for their export.
--
-- Spotify's Extended Streaming History takes up to 30 days. When a user says they've requested
-- it, /stats switches to a "Waiting for your Spotify export" state with the request date and a
-- reminder to come back. Stored in the database (not in the browser) so it follows the user to
-- every device. One row per user; deleted when they cancel (and by #20 after an upload).
--
-- Its own owner-only table instead of a column on `profiles`: profiles are public read, and
-- whether someone is waiting for a Spotify export is nobody else's business.
-- New table only, so it's safe for the code on `main`.

create table public.spotify_export_requests (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.spotify_export_requests enable row level security;

create policy "Users can view their own export request"
  on public.spotify_export_requests for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own export request"
  on public.spotify_export_requests for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own export request"
  on public.spotify_export_requests for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own export request"
  on public.spotify_export_requests for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- The hosted project doesn't auto-grant new tables to the API roles (#8).
grant select, insert, update, delete on public.spotify_export_requests to authenticated;
grant all on public.spotify_export_requests to service_role;
