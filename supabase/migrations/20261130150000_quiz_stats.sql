-- Quiz stats per user (#14): totals, accuracy input per difficulty and streaks, computed in the
-- database so the app never has to page through every `quiz_attempts` row.
--
-- SECURITY INVOKER: the caller's RLS applies, so today you only get numbers for your own attempts
-- (anyone else's come back as zeros). When #30 / #32 open up other people's quiz stats, widening
-- the `quiz_attempts` select policy is enough; this function doesn't need to change.
--
-- Always returns exactly one row (zeros when there are no attempts).
-- Streaks follow answer order (answered_at, then id): best = longest run of correct answers,
-- current = correct answers since the last wrong one.

create function public.quiz_stats(p_user_id uuid)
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
security invoker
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

-- Functions are executable by PUBLIC by default; only signed-in users (and the service role) need it.
revoke execute on function public.quiz_stats(uuid) from public, anon;
grant execute on function public.quiz_stats(uuid) to authenticated, service_role;
