-- #25 See fun facts about my listening.
--
-- One row of fun facts for a user since a moment (null = lifetime), read from the merged
-- `listening_plays` view (#23), so a play in both the Spotify file and ListenBrainz counts once.
-- Same ranges as `listening_song_totals` (#24); the app calls it once per range.
--
-- Everything is about *when* and *what* you played, not how long, so ListenBrainz plays are as
-- exact here as Spotify file plays (their timestamps are real; only their minutes are estimated).
-- Days and hours are in Europe/Amsterdam, the time zone /stats shows dates in.
--
-- - Counted plays = plays of at least 30 seconds (Spotify's rule, as in #24). They drive:
--   - `hour_plays` (24 values, hour 0-23) and `weekday_plays` (7 values, Monday-Sunday): plays
--     per hour of the day / day of the week; the app picks the favourites.
--   - `longest_streak_days` + `streak_start` / `streak_end`: most days in a row with a counted
--     play (the most recent one on a tie).
--   - `first_song_id` / `first_played_at`: the first counted play in the range (lifetime = your
--     first ever Avenged Sevenfold play).
--   - `replay_song_id` / `replay_day` / `replay_plays`: the song played most often on a single
--     day (most recent day on a tie).
-- - Skips use every play, short ones included (a skip is usually short). Only the Spotify file
--   records skips (ListenBrainz has `skipped = null`), so `has_skip_data` says whether the range
--   has any play with skip info; `skipped_song_id` / `skipped_count` / `skipped_song_plays` = the
--   song skipped most often (then the highest skip share), out of its plays with skip info.
--
-- Always exactly one row (zeros / nulls without plays). SECURITY INVOKER: RLS on `plays` /
-- `listening_imports` decides whose rows count (today only your own). #30/#32 only need wider
-- select policies there.

create function public.listening_fun_facts(p_user_id uuid, p_since timestamptz default null)
returns table (
  hour_plays bigint[],
  weekday_plays bigint[],
  longest_streak_days integer,
  streak_start date,
  streak_end date,
  first_song_id bigint,
  first_played_at timestamptz,
  replay_song_id bigint,
  replay_day date,
  replay_plays bigint,
  has_skip_data boolean,
  skipped_song_id bigint,
  skipped_count bigint,
  skipped_song_plays bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with range_plays as (
    select
      lp.song_id,
      lp.played_at,
      lp.ms_played,
      lp.skipped,
      lp.played_at at time zone 'Europe/Amsterdam' as local_at
    from public.listening_plays lp
    where lp.user_id = p_user_id
      and (p_since is null or lp.played_at >= p_since)
  ),
  counted as (
    select * from range_plays where ms_played >= 30000
  ),
  hour_counts as (
    select extract(hour from local_at)::integer as hour, count(*) as plays
    from counted
    group by 1
  ),
  weekday_counts as (
    select extract(isodow from local_at)::integer as weekday, count(*) as plays
    from counted
    group by 1
  ),
  days as (
    select distinct local_at::date as day from counted
  ),
  islands as (
    select day, day - (row_number() over (order by day))::integer as island
    from days
  ),
  streak as (
    select count(*)::integer as days, min(day) as first_day, max(day) as last_day
    from islands
    group by island
    order by days desc, first_day desc
    limit 1
  ),
  first_play as (
    select song_id, played_at
    from counted
    order by played_at, song_id
    limit 1
  ),
  replay as (
    select song_id, local_at::date as day, count(*) as plays
    from counted
    group by 1, 2
    order by plays desc, day desc, song_id
    limit 1
  ),
  skip_info as (
    select song_id, count(*) filter (where skipped) as skips, count(*) as plays
    from range_plays
    where skipped is not null
    group by song_id
  ),
  most_skipped as (
    select song_id, skips, plays
    from skip_info
    where skips > 0
    order by skips desc, skips::numeric / plays desc, song_id
    limit 1
  )
  select
    (
      select array_agg(coalesce(c.plays, 0) order by g.hour)
      from generate_series(0, 23) as g(hour)
      left join hour_counts c on c.hour = g.hour
    ),
    (
      select array_agg(coalesce(c.plays, 0) order by g.weekday)
      from generate_series(1, 7) as g(weekday)
      left join weekday_counts c on c.weekday = g.weekday
    ),
    coalesce((select days from streak), 0),
    (select first_day from streak),
    (select last_day from streak),
    (select song_id from first_play),
    (select played_at from first_play),
    (select song_id from replay),
    (select day from replay),
    (select plays from replay),
    exists (select 1 from skip_info),
    (select song_id from most_skipped),
    (select skips from most_skipped),
    (select plays from most_skipped);
$$;

comment on function public.listening_fun_facts(uuid, timestamptz) is
  'Fun facts since p_since (null = lifetime), Europe/Amsterdam: plays per hour/weekday, longest daily streak, first play, most replays of one song in a day (plays >= 30 s), most skipped song (Spotify file only). Reads listening_plays (#25).';

-- Postgres grants EXECUTE to PUBLIC by default (#14).
revoke all on function public.listening_fun_facts(uuid, timestamptz) from public, anon;
grant execute on function public.listening_fun_facts(uuid, timestamptz) to authenticated, service_role;
