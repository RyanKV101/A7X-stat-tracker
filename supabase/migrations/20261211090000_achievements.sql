-- #48 Hidden achievements.
--
-- 1. `achievements`: the list of achievements (id, category, position, active). Names and
--    descriptions live in the app (`src/lib/achievements/achievements.ts`), so they can be reworded
--    without a migration; the ids here are the keys. Public read. New achievements are added by a
--    migration (row here + rule in claim_achievements + entry in the app).
-- 2. `user_achievements`: who earned what and when, plus `seen_at` (when the "achievement unlocked"
--    toast was shown). Only the owner and the team read it directly; nobody writes it directly.
-- 3. `claim_achievements(p_scope, p_egg)`: the only way in. Checks the caller's own data on the
--    server and adds what they earned, then returns (and marks seen) everything not shown yet.
--    Easter eggs (#46) are typed in the browser, so those are claimed by the browser: the server
--    only checks the egg id and the login (Ryan: fine, it's just for fun).
-- 4. `profile_achievements(p_user_id)`: someone's earned achievements as a visitor may see them:
--    quiz ones follow the quiz stats setting, listening ones the listening stats setting (#32),
--    easter eggs, the team one and the completion ones are always visible.
-- 5. Completion badges: 'eggs-all' (every easter egg achievement) and 'all-achievements' (every
--    achievement). Both follow whatever achievements exist and are on, so they never need changing.
--    Adding an achievement (or turning one back on) takes them away from everyone who doesn't have
--    the new one (trigger `achievements_reset_completion`); they're earned again with it.
-- 6. Dev panel (#48, owner + devs): `dev_list_achievements`, `dev_set_achievement_active` (turn one
--    off: hidden everywhere, not awarded, not counted; earned rows are kept) and
--    `dev_delete_achievement` (removes it and everyone's earned copy). Audit `achievement.enable` /
--    `achievement.disable` / `achievement.delete`.
--
-- New tables and functions only, so safe for the code on `main`.

create type public.achievement_category as enum ('quiz', 'listening', 'eggs', 'social', 'completion');

-- Achievements --------------------------------------------------------------------------------

create table public.achievements (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 40),
  category public.achievement_category not null,
  position smallint not null unique check (position between 1 and 100),
  -- Off = hidden everywhere, not awarded and not counted for the completion badges (#48 panel).
  active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.achievements is
  'Hidden achievements (#48). Names/descriptions are in the app; ids are the keys. Rules in claim_achievements.';

insert into public.achievements (id, category, position) values
  ('quiz-streak', 'quiz', 1),
  ('album-run', 'listening', 2),
  ('team-friend', 'social', 3),
  ('egg-nightmare', 'eggs', 4),
  ('egg-bat-country', 'eggs', 5),
  ('egg-hail-to-the-king', 'eggs', 6),
  ('egg-konami', 'eggs', 7),
  ('eggs-all', 'eggs', 8),
  ('all-achievements', 'completion', 9);

alter table public.achievements enable row level security;

create policy "Achievements are viewable by everyone"
  on public.achievements for select
  to anon, authenticated
  using (true);

revoke all on public.achievements from public, anon, authenticated;
grant select on public.achievements to anon, authenticated;
grant all on public.achievements to service_role;

-- Earned achievements -------------------------------------------------------------------------

create table public.user_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null references public.achievements (id) on delete cascade,
  earned_at timestamptz not null default now(),
  seen_at timestamptz,
  primary key (user_id, achievement_id)
);

create index user_achievements_achievement_idx on public.user_achievements (achievement_id);

comment on table public.user_achievements is
  'Achievements a user earned (#48). Written only by claim_achievements; seen_at = toast shown.';

alter table public.user_achievements enable row level security;

-- Your own, and the team's view in the dev panel. Visitors go through profile_achievements.
create policy "Own achievements and the team can read"
  on public.user_achievements for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.staff_role()) is not null);

revoke all on public.user_achievements from public, anon, authenticated;
grant select on public.user_achievements to authenticated;
grant all on public.user_achievements to service_role;

-- Rules -----------------------------------------------------------------------------------------

-- Longest run of right quiz answers in a row (answer order, like quiz_stats). Internal.
create function public.achievement_quiz_best_streak(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(max(run), 0)::integer
  from (
    select count(*) as run
    from (
      select
        a.correct,
        count(*) filter (where not a.correct) over (order by a.answered_at, a.id) as wrong_before
      from public.quiz_attempts a
      where a.user_id = p_user_id
    ) t
    where t.correct
    group by t.wrong_before
  ) runs;
$$;

-- Whether the user played a whole studio album or EP in one go: every song of it (not skipped,
-- any order, repeats fine) in one unbroken stretch of plays from that release only. A stretch breaks
-- on a play of a song from another release or on a pause: two plays more than 30 minutes plus the
-- longer of the two songs apart (Spotify gives end times, ListenBrainz start times, so the song
-- length is allowed for). Skipped plays are left out entirely. Internal.
create function public.achievement_album_run(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with plays as (
    select
      lp.id,
      lp.song_id,
      lp.played_at,
      lp.ms_played,
      s.album_id,
      lag(s.album_id) over w as prev_album,
      lag(lp.played_at) over w as prev_at,
      lag(lp.ms_played) over w as prev_ms
    from public.listening_plays lp
    join public.songs s on s.id = lp.song_id
    where lp.user_id = p_user_id
      and lp.skipped is not true
    window w as (order by lp.played_at, lp.id)
  ),
  marked as (
    select
      p.*,
      sum(
        case
          when p.prev_album is distinct from p.album_id
            or p.played_at - p.prev_at
              > interval '30 minutes' + make_interval(secs => greatest(p.ms_played, p.prev_ms) / 1000.0)
          then 1
          else 0
        end
      ) over (order by p.played_at, p.id) as stretch
    from plays p
  ),
  stretches as (
    select m.album_id, count(distinct m.song_id) as songs
    from marked m
    group by m.stretch, m.album_id
  )
  select exists (
    select 1
    from stretches st
    join public.albums al on al.id = st.album_id
    where al.album_type in ('studio', 'ep')
      and st.songs = (select count(*) from public.songs s where s.album_id = st.album_id)
  );
$$;

-- Whether the user follows a team member (any role) who follows them back. Internal.
create function public.achievement_team_friend(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.follows f
    join public.dev_users d on d.user_id = f.following_id
    join public.follows back
      on back.follower_id = f.following_id and back.following_id = f.follower_id
    where f.follower_id = p_user_id
  );
$$;

revoke all on function public.achievement_quiz_best_streak(uuid) from public, anon, authenticated;
revoke all on function public.achievement_album_run(uuid) from public, anon, authenticated;
revoke all on function public.achievement_team_friend(uuid) from public, anon, authenticated;

-- Claiming ---------------------------------------------------------------------------------------

-- Checks the caller's achievements and adds the ones they earned, then returns every earned
-- achievement whose toast wasn't shown yet and marks them seen (so each toast shows once).
-- p_scope: 'all' | 'quiz' | 'listening' | 'social' | 'none' (only what's needed after an action;
-- 'none' with p_egg for an easter egg). p_egg: an easter egg id from #46 that has an achievement
-- `egg-<id>` (e.g. 'nightmare'). Turned-off achievements are never awarded or returned. The
-- completion badges are checked on every call. Logged out: nothing.
-- Errors: 22023 `invalid_scope` / `unknown_egg`.
create function public.claim_achievements(p_scope text default 'all', p_egg text default null)
returns table (achievement_id text, earned_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_new text[] := '{}';
begin
  if p_scope is null or p_scope not in ('all', 'quiz', 'listening', 'social', 'none') then
    raise exception 'invalid_scope' using errcode = '22023';
  end if;
  if p_egg is not null and not exists (
    select 1 from public.achievements a
    where a.id = 'egg-' || p_egg and a.category = 'eggs'
  ) then
    raise exception 'unknown_egg' using errcode = '22023';
  end if;
  if v_uid is null
    or not exists (select 1 from public.profiles p where p.id = v_uid) then
    return;
  end if;

  if p_egg is not null then
    v_new := v_new || ('egg-' || p_egg);
  end if;

  -- Each rule only runs while the achievement is still missing.
  if p_scope in ('all', 'quiz')
    and not exists (
      select 1 from public.user_achievements ua
      where ua.user_id = v_uid and ua.achievement_id = 'quiz-streak'
    )
    and public.achievement_quiz_best_streak(v_uid) >= 7 then
    v_new := v_new || 'quiz-streak'::text;
  end if;

  if p_scope in ('all', 'listening')
    and not exists (
      select 1 from public.user_achievements ua
      where ua.user_id = v_uid and ua.achievement_id = 'album-run'
    )
    and public.achievement_album_run(v_uid) then
    v_new := v_new || 'album-run'::text;
  end if;

  if p_scope in ('all', 'social')
    and not exists (
      select 1 from public.user_achievements ua
      where ua.user_id = v_uid and ua.achievement_id = 'team-friend'
    )
    and public.achievement_team_friend(v_uid) then
    v_new := v_new || 'team-friend'::text;
  end if;

  -- Only achievements that exist and are on.
  insert into public.user_achievements (user_id, achievement_id)
  select v_uid, a.id
  from public.achievements a
  where a.id = any (v_new) and a.active
  on conflict do nothing;

  -- Completion badges, against whatever achievements are on right now. 'eggs-all' first, because
  -- it counts towards 'all-achievements'.
  insert into public.user_achievements (user_id, achievement_id)
  select v_uid, 'eggs-all'
  where exists (select 1 from public.achievements a where a.id = 'eggs-all' and a.active)
    and exists (
      select 1 from public.achievements a
      where a.category = 'eggs' and a.active and a.id <> 'eggs-all'
    )
    and not exists (
      select 1 from public.achievements a
      where a.category = 'eggs' and a.active and a.id <> 'eggs-all'
        and not exists (
          select 1 from public.user_achievements ua
          where ua.user_id = v_uid and ua.achievement_id = a.id
        )
    )
  on conflict do nothing;

  insert into public.user_achievements (user_id, achievement_id)
  select v_uid, 'all-achievements'
  where exists (select 1 from public.achievements a where a.id = 'all-achievements' and a.active)
    and not exists (
      select 1 from public.achievements a
      where a.active and a.id <> 'all-achievements'
        and not exists (
          select 1 from public.user_achievements ua
          where ua.user_id = v_uid and ua.achievement_id = a.id
        )
    )
  on conflict do nothing;

  return query
  update public.user_achievements ua
  set seen_at = now()
  from public.achievements a
  where ua.user_id = v_uid
    and ua.seen_at is null
    and a.id = ua.achievement_id
    and a.active
  returning ua.achievement_id, ua.earned_at;
end;
$$;

comment on function public.claim_achievements(text, text) is
  'Adds the caller''s newly earned achievements (#48) and returns the ones not shown yet (marking them seen).';

revoke all on function public.claim_achievements(text, text) from public, anon;
grant execute on function public.claim_achievements(text, text) to authenticated, service_role;

-- Completion badges reset ----------------------------------------------------------------------

-- A new achievement (or one turned back on) takes 'all-achievements' away from everyone who
-- doesn't have it, and a new easter egg one also 'eggs-all'. They come back (with a new toast)
-- once the new one is earned.
create function public.achievements_reset_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.active then
    return null;
  end if;
  delete from public.user_achievements ua
  where (
      (ua.achievement_id = 'all-achievements' and new.id <> 'all-achievements')
      or (ua.achievement_id = 'eggs-all' and new.category = 'eggs' and new.id <> 'eggs-all')
    )
    and not exists (
      select 1 from public.user_achievements own
      where own.user_id = ua.user_id and own.achievement_id = new.id
    );
  return null;
end;
$$;

revoke all on function public.achievements_reset_completion() from public, anon, authenticated;

create trigger achievements_reset_completion_insert
  after insert on public.achievements
  for each row execute function public.achievements_reset_completion();

create trigger achievements_reset_completion_enable
  after update of active on public.achievements
  for each row
  when (new.active and not old.active)
  execute function public.achievements_reset_completion();

-- Someone's earned achievements as the caller may see them: own and the team's view = all; others
-- by category (quiz / listening follow can_view_stats, the rest always). Turned-off ones are left out. Hidden (suspended)
-- profiles show nothing to others. Oldest first.
create function public.profile_achievements(p_user_id uuid)
returns table (
  achievement_id text,
  category public.achievement_category,
  earned_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select ua.achievement_id, a.category, ua.earned_at
  from public.user_achievements ua
  join public.achievements a on a.id = ua.achievement_id
  where ua.user_id = p_user_id
    and a.active
    and (
      p_user_id is not distinct from (select auth.uid())
      or (select public.staff_role()) is not null
      or (
        not public.profile_is_hidden(p_user_id)
        and case a.category
          when 'quiz' then public.can_view_stats(p_user_id, 'quiz')
          when 'listening' then public.can_view_stats(p_user_id, 'listening')
          else true
        end
      )
    )
  order by ua.earned_at, a.position;
$$;

comment on function public.profile_achievements(uuid) is
  'A user''s earned achievements (#48) filtered by what the caller may see (stats settings, #32).';

revoke all on function public.profile_achievements(uuid) from public;
grant execute on function public.profile_achievements(uuid) to anon, authenticated, service_role;

-- Dev panel (owner + devs) -----------------------------------------------------------------------

-- Every achievement with how many users earned it, in order.
create function public.dev_list_achievements()
returns table (
  id text,
  category public.achievement_category,
  "position" smallint,
  active boolean,
  earned_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.staff_assert('{owner,dev}');
  return query
  select a.id, a.category, a.position, a.active,
    (select count(*) from public.user_achievements ua where ua.achievement_id = a.id)
  from public.achievements a
  order by a.position;
end;
$$;

-- Turns an achievement on or off. Returns whether anything changed (no audit row when not).
-- Errors: P0002 `achievement_not_found`.
create function public.dev_set_achievement_active(p_id text, p_active boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_old boolean;
begin
  select a.active into v_old from public.achievements a where a.id = p_id for update;
  if not found then
    raise exception 'achievement_not_found' using errcode = 'P0002';
  end if;
  if v_old = p_active then
    return false;
  end if;
  update public.achievements set active = p_active where id = p_id;
  perform public.dev_log(
    v_actor,
    case when p_active then 'achievement.enable' else 'achievement.disable' end,
    null,
    jsonb_build_object('achievement_id', p_id)
  );
  return true;
end;
$$;

-- Deletes an achievement and everyone's earned copy for good. Returns how many users had it.
-- Errors: P0002 `achievement_not_found`.
create function public.dev_delete_achievement(p_id text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_earned integer;
begin
  perform 1 from public.achievements a where a.id = p_id for update;
  if not found then
    raise exception 'achievement_not_found' using errcode = 'P0002';
  end if;
  select count(*) into v_earned from public.user_achievements ua where ua.achievement_id = p_id;
  delete from public.achievements where id = p_id;
  perform public.dev_log(
    v_actor,
    'achievement.delete',
    null,
    jsonb_build_object('achievement_id', p_id, 'earned_by', v_earned)
  );
  return v_earned;
end;
$$;

revoke all on function public.dev_list_achievements() from public, anon;
revoke all on function public.dev_set_achievement_active(text, boolean) from public, anon;
revoke all on function public.dev_delete_achievement(text) from public, anon;
grant execute on function public.dev_list_achievements() to authenticated, service_role;
grant execute on function public.dev_set_achievement_active(text, boolean) to authenticated, service_role;
grant execute on function public.dev_delete_achievement(text) to authenticated, service_role;
