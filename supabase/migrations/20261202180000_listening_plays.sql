-- #23 Combine Spotify file and ListenBrainz data.
--
-- Both sources are stored side by side in `plays` (`source` = 'spotify_file' / 'listenbrainz',
-- each with its own unique key). The stats (#24-#26) read the merged list from the views below
-- instead of `plays`, so no play is counted twice:
-- - the Spotify file is leading up to the end of its export end date (Europe/Amsterdam, the
--   time zone /stats shows dates in): every 'spotify_file' play counts;
-- - ListenBrainz plays only count from the next midnight on (`listenbrainz_from`);
-- - without a Spotify file, ListenBrainz covers everything.
-- 'lastfm' plays (#22's first version, never used in production) are left out.
--
-- "Data up to" for the file = the latest `listening_imports.export_end_date` (#21). An upload that
-- was interrupted before `listening_imports` got its row still stored Spotify plays, so the latest
-- 'spotify_file' play counts too; that way ListenBrainz never doubles those plays.
--
-- Every play carries `is_estimate` (Spotify file = exact `ms_played`, ListenBrainz = song length),
-- so every number built on these views can tell whether it's exact, an estimate or a mix.
--
-- Both views are SECURITY INVOKER: RLS on `plays` / `listening_imports` decides whose rows show
-- (today only your own; #30/#32 only need wider select policies on those tables).

create view public.listening_coverage
  with (security_invoker = true)
as
select
  c.user_id,
  max(c.covered_until) as spotify_until,
  (
    date_trunc('day', max(c.covered_until) at time zone 'Europe/Amsterdam') + interval '1 day'
  ) at time zone 'Europe/Amsterdam' as listenbrainz_from
from (
  select user_id, export_end_date as covered_until
  from public.listening_imports
  union all
  select user_id, played_at
  from public.plays
  where source = 'spotify_file'
) c
group by c.user_id;

comment on view public.listening_coverage is
  'Per user: how far the Spotify file reaches (spotify_until) and from when ListenBrainz plays count (listenbrainz_from). No row = no Spotify data, ListenBrainz covers everything (#23).';

create view public.listening_plays
  with (security_invoker = true)
as
select
  p.id,
  p.user_id,
  p.song_id,
  p.played_at,
  p.ms_played,
  p.skipped,
  p.source,
  p.is_estimate
from public.plays p
left join public.listening_coverage c on c.user_id = p.user_id
where p.source = 'spotify_file'
  or (
    p.source = 'listenbrainz'
    and (c.listenbrainz_from is null or p.played_at >= c.listenbrainz_from)
  );

comment on view public.listening_plays is
  'Spotify file + ListenBrainz plays without doubles: the file leads up to the end of its export end date, ListenBrainz counts after it (#23). Use this for stats, not plays.';

-- The hosted project doesn't auto-grant new relations (#8). Read-only, logged-in users only.
revoke all on public.listening_coverage, public.listening_plays from public, anon;
grant select on public.listening_coverage, public.listening_plays to authenticated, service_role;
