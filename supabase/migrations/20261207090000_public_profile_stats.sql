-- #30 View someone else's profile.
--
-- `/u/<username>` now shows a fan's listener title, quiz stats and listening stats (all ranges +
-- fun facts). Until #32 adds privacy settings, everyone's stats are public, logged out too
-- (Ryan's choice, 2026-12-07).
--
-- Only the numbers go public, not the rows behind them: `plays`, `listening_imports` and
-- `quiz_attempts` keep their owner-only RLS, so nobody can page through someone else's play
-- history via the API. Instead the three stats functions become SECURITY DEFINER (they read the
-- tables as their owner, past RLS) and ask `can_view_stats(user, kind)` whether the caller may see
-- that user's stats. Hidden stats come back as an empty result (zeros / no rows).
--
-- #32 only has to replace the body of `can_view_stats` (own stats always, then the owner's
-- setting: everyone / followers only / only me); the stats functions stay as they are.
--
-- Bodies of the three functions are unchanged apart from the gate (copied from
-- 20261130150000_quiz_stats.sql, 20261203090000_listening_stats.sql and
-- 20261203120000_listening_fun_facts.sql). Same signatures, so the code on `main` keeps working
-- (it only asks for your own stats).

create function public.can_view_stats(p_user_id uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Public for now (#30). #32: `p_user_id = (select auth.uid())` or the owner's setting for
  -- p_kind allows the caller. Unknown kinds are never visible.
  select p_user_id is not null and p_kind in ('listening', 'quiz');
$$;

comment on function public.can_view_stats(uuid, text) is
  'Whether the caller may see p_user_id''s stats of kind ''listening'' or ''quiz''. Everything is public until #32 adds privacy settings (#30).';

create or replace function public.quiz_stats(p_user_id uuid)
returns table (
  total_answered integer,
  total_correct integer,
  easy_answered integer,
  easy_correct integer,
  medium_answered integer,
  medium_correct integer,
  hard_answered integer,
  hard_correct integer,
  best_streak integer,
  current_streak integer,
  last_answered_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with ordered as (
    select
      a.correct,
      a.difficulty,
      a.answered_at,
      row_number() over (order by a.answered_at, a.id) as position
    from public.quiz_attempts a
    where a.user_id = p_user_id
      and (select public.can_view_stats(p_user_id, 'quiz'))
  ),
  attempts as (
    select
      *,
      -- Gaps and islands: within a run of equal `correct` values this difference is constant.
      position - row_number() over (partition by correct order by position) as run_id
    from ordered
  ),
  runs as (
    select count(*)::integer as length
    from attempts
    where correct
    group by run_id
  )
  select
    count(*)::integer,
    count(*) filter (where correct)::integer,
    count(*) filter (where difficulty = 'easy')::integer,
    count(*) filter (where difficulty = 'easy' and correct)::integer,
    count(*) filter (where difficulty = 'medium')::integer,
    count(*) filter (where difficulty = 'medium' and correct)::integer,
    count(*) filter (where difficulty = 'hard')::integer,
    count(*) filter (where difficulty = 'hard' and correct)::integer,
    coalesce((select max(length) from runs), 0),
    (
      count(*) filter (
        where correct
          and position > coalesce((select max(position) from attempts where not correct), 0)
      )
    )::integer,
    max(answered_at)
  from attempts;
$$;

create or replace function public.listening_song_totals(p_user_id uuid, p_since timestamptz default null)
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
security definer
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
    and (select public.can_view_stats(p_user_id, 'listening'))
    and (p_since is null or lp.played_at >= p_since)
  group by lp.song_id;
$$;

create or replace function public.listening_fun_facts(p_user_id uuid, p_since timestamptz default null)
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
security definer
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
      and (select public.can_view_stats(p_user_id, 'listening'))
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

comment on function public.quiz_stats(uuid) is
  'All-time quiz stats of p_user_id: totals, per difficulty, best/current streak. Public via can_view_stats (#14, #30).';

-- Postgres grants EXECUTE to PUBLIC by default (#14). Profiles are public (logged out too), so
-- their stats are readable by anon as well; the gate above decides whose numbers come back.
revoke all on function public.can_view_stats(uuid, text) from public;
revoke all on function public.quiz_stats(uuid) from public;
revoke all on function public.listening_song_totals(uuid, timestamptz) from public;
revoke all on function public.listening_fun_facts(uuid, timestamptz) from public;
grant execute on function public.can_view_stats(uuid, text) to anon, authenticated, service_role;
grant execute on function public.quiz_stats(uuid) to anon, authenticated, service_role;
grant execute on function public.listening_song_totals(uuid, timestamptz)
  to anon, authenticated, service_role;
grant execute on function public.listening_fun_facts(uuid, timestamptz)
  to anon, authenticated, service_role;
