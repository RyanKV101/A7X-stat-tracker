-- #32 Control who sees my stats.
--
-- Every fan picks, separately for listening stats and quiz stats, who may see them on their public
-- profile: everyone (default, same as before), followers only (people who follow them) or only
-- them. #30 already routes the three stats functions through `can_view_stats(user, kind)`; this
-- migration stores the settings and replaces that function's body, so the check happens in the
-- database and the API can't be used around it. The raw rows (`plays`, `listening_imports`,
-- `quiz_attempts`) keep their owner-only RLS as before.
--
-- The lifetime listener title stays visible when listening stats are hidden (Ryan's choice,
-- 2026-12-07). To show it without giving away the exact minutes, `listener_title_minutes` returns
-- the exact lifetime minutes only to callers who may see the listening stats; everyone else gets
-- the minimum of the title tier reached (or 0), which gives the same title and nothing more.
--
-- Safe for the code on `main`: only new columns, a new function and a new body for
-- `can_view_stats` that still returns true for everyone with the default settings.

create type public.stats_visibility as enum ('everyone', 'followers', 'only_me');

comment on type public.stats_visibility is
  'Who may see a fan''s listening or quiz stats: everyone, people who follow them, or only them (#32).';

alter table public.profiles
  add column listening_visibility public.stats_visibility not null default 'everyone',
  add column quiz_visibility public.stats_visibility not null default 'everyone';

comment on column public.profiles.listening_visibility is
  'Who may see this fan''s listening stats (#32). Enforced by can_view_stats.';
comment on column public.profiles.quiz_visibility is
  'Who may see this fan''s quiz stats (#32). Enforced by can_view_stats.';

-- Profiles are public read and owners can update their own row (#3, #8): the table grants cover
-- the new columns, no new grants needed. Public read is intended: the profile page needs the
-- setting to explain why stats are hidden.

create or replace function public.can_view_stats(p_user_id uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Your own stats always; someone else's according to their setting for p_kind. Logged out
  -- (auth.uid() null) only sees 'everyone'. Unknown kinds are never visible. The service role has
  -- no auth.uid() either, so it gets the same answer as a logged-out visitor.
  select p_user_id is not null
    and p_kind in ('listening', 'quiz')
    and (
      p_user_id is not distinct from (select auth.uid())
      or exists (
        select 1
        from public.profiles p
        where p.id = p_user_id
          and case
            case p_kind when 'listening' then p.listening_visibility else p.quiz_visibility end
            when 'everyone' then true
            when 'followers' then exists (
              select 1
              from public.follows f
              where f.following_id = p_user_id
                and f.follower_id = (select auth.uid())
            )
            else false
          end
      )
    );
$$;

comment on function public.can_view_stats(uuid, text) is
  'Whether the caller may see p_user_id''s stats of kind ''listening'' or ''quiz'': own stats always, others by profiles.listening_visibility / quiz_visibility (#30, #32).';

create function public.listener_title_minutes(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  -- Lifetime minutes rounded like the app's `msToMinutes` (Math.round of ms / 60,000). Keep the
  -- thresholds in sync with LISTENER_TITLE_THRESHOLDS.lifetime in src/lib/stats/listener-title.ts.
  with total as (
    select round(coalesce(sum(lp.ms_played), 0) / 60000.0)::integer as minutes
    from public.listening_plays lp
    where lp.user_id = p_user_id
  )
  select case
    when (select public.can_view_stats(p_user_id, 'listening')) then t.minutes
    else coalesce(
      (
        select max(threshold)
        from unnest(array[60, 300, 1000, 3000, 7500, 15000, 30000, 60000]) as threshold
        where threshold <= t.minutes
      ),
      0
    )
  end
  from total t
  where p_user_id is not null;
$$;

comment on function public.listener_title_minutes(uuid) is
  'Lifetime listening minutes for the listener title (#26, #32): exact when the caller may see the listening stats, else the minimum of the tier reached.';

revoke all on function public.listener_title_minutes(uuid) from public;
grant execute on function public.listener_title_minutes(uuid) to anon, authenticated, service_role;
