-- #24 See my listening stats per time range.
--
-- Per song: how often and how long a user listened since a moment (null = lifetime), read from
-- the merged `listening_plays` view (#23), so a play that's in the Spotify file and in
-- ListenBrainz counts once. At most one row per song (121 today), so the app builds everything
-- else from it: totals, top songs, top albums (via the cached song list).
--
-- - `plays`: plays of at least 30 seconds, Spotify's own rule for counting a stream. The Spotify
--   upload stores every matched play, also skips of a few seconds (#20); ListenBrainz plays carry
--   the song length, so they always count.
-- - `ms_played`: every play, short ones included (time you really listened). Exact for Spotify
--   file plays, song length per play for ListenBrainz (`is_estimate`).
-- - `estimated_ms`: the part of `ms_played` that is estimated, so every number can say whether
--   it's exact, an estimate or a mix.
-- - `first_played_at` / `last_played_at`: over every play of the song in the window.
--
-- SECURITY INVOKER: RLS on `plays` / `listening_imports` decides whose rows count (today only your
-- own; another user's id gives no rows). #30/#32 only need wider select policies there.

create function public.listening_song_totals(p_user_id uuid, p_since timestamptz default null)
returns table (
  song_id bigint,
  plays bigint,
  ms_played bigint,
  estimated_ms bigint,
  first_played_at timestamptz,
  last_played_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    lp.song_id,
    count(*) filter (where lp.ms_played >= 30000) as plays,
    coalesce(sum(lp.ms_played), 0)::bigint as ms_played,
    coalesce(sum(lp.ms_played) filter (where lp.is_estimate), 0)::bigint as estimated_ms,
    min(lp.played_at) as first_played_at,
    max(lp.played_at) as last_played_at
  from public.listening_plays lp
  where lp.user_id = p_user_id
    and (p_since is null or lp.played_at >= p_since)
  group by lp.song_id;
$$;

comment on function public.listening_song_totals(uuid, timestamptz) is
  'Per song since p_since (null = lifetime): plays of >= 30 s, ms listened (all plays), estimated part of it, first/last play. Reads listening_plays, so nothing is counted twice (#24).';

-- Postgres grants EXECUTE to PUBLIC by default (#14).
revoke all on function public.listening_song_totals(uuid, timestamptz) from public, anon;
grant execute on function public.listening_song_totals(uuid, timestamptz) to authenticated, service_role;
