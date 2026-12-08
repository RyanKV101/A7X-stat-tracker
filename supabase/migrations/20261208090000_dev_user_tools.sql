-- #34 Dev: look up users and fix accounts.
--
-- Builds on the dev panel (#33). This migration adds:
--   * Staff roles: `dev_users` gets a `role` (owner / dev / head_mod / mod) and `granted_by`.
--     The owner (DevBat) is a role of its own and can't be granted or removed from the panel.
--     Who may do what:
--       - owner + dev: everything in the panel except managing roles (the owner manages roles too).
--       - head_mod + mod: moderate profiles (nickname, bio, username, pictures), tags and special
--         listener titles. No account details, bans, deletes or listening data.
--       - Managing roles: the owner grants/removes dev, head_mod and mod; a head mod only mod.
--     `dev_assert()` (#33) now means "any staff role" (panel access: search, tags, moderation).
--     Dev-only functions call `staff_assert('{owner,dev}')`. `is_dev()` = owner or dev.
--     `staff_role()` tells the caller their role (the proxy and menus use it).
--   * Suspensions: `account_suspensions` (reason, until, by whom) next to Supabase Auth's own
--     `auth.users.banned_until`, which is what blocks logging in. A suspended (banned) profile is
--     hidden: the profiles select policy leaves it out for everyone but the user and staff, and
--     the public fan search skips it. A timed ban ends by itself when `banned_until` passes.
--   * Special listener titles: `profile_title_overrides` (a tier 1-8 for the emblem, optionally
--     a custom title text), shown instead of the earned lifetime title on the profile.
--   * Dev functions for user details, profile moderation, logging out everywhere, suspending,
--     freeing usernames held by unverified sign-ups, ListenBrainz fixes, deleting or redoing plays
--     and managing staff roles. Every one checks the role and writes its audit row in the same
--     transaction; admin-API actions (resend verification, delete account, ListenBrainz sync) log
--     through `dev_log_action` right after (or, for deletes, right before).
--
-- Errors the app maps to messages: 42501 = role missing, P0002 `user_not_found` /
-- `profile_not_found` / `not_connected`, P0001 for the rest (named in each function).
--
-- Safe for the code on `main`: new type, columns with defaults, tables and functions; the
-- profiles policy only hides suspended users (nobody is suspended before this ships).

-- Staff roles ----------------------------------------------------------------------------------

create type public.staff_role as enum ('owner', 'dev', 'head_mod', 'mod');

comment on type public.staff_role is
  'Roles in the dev panel (#34): owner (Ryan), dev, head_mod, mod. See the #34 migration header.';

alter table public.dev_users
  add column role public.staff_role not null default 'dev',
  add column granted_by uuid references auth.users (id) on delete set null;

-- There is one owner.
create unique index dev_users_one_owner on public.dev_users (role) where role = 'owner';
create index dev_users_role_idx on public.dev_users (role, granted_at);

comment on table public.dev_users is
  'Staff of the dev panel (#33, roles since #34). Read through staff_role() / dev_list_staff(); changed with dev_grant_role / dev_revoke_role (owner only via SQL).';

-- DevBat is the owner (inserted as a dev by #33 when the profile existed).
insert into public.dev_users (user_id, role, note)
select p.id, 'owner', 'Site owner (#33)'
from public.profiles p
where p.username = 'DevBat'
on conflict (user_id) do update set role = 'owner';

create function public.staff_role()
returns public.staff_role
language sql
stable
security definer
set search_path = ''
as $$
  select d.role from public.dev_users d where d.user_id = (select auth.uid());
$$;

comment on function public.staff_role() is
  'The caller''s staff role (#34), null for everyone else (also logged out and the service role).';

revoke all on function public.staff_role() from public;
grant execute on function public.staff_role() to anon, authenticated, service_role;

-- is_dev() (#33): owner or dev since #34 (mods are staff, not devs).
create or replace function public.is_dev()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dev_users d
    where d.user_id = (select auth.uid()) and d.role in ('owner', 'dev')
  );
$$;

comment on function public.is_dev() is
  'Whether the caller is the owner or a dev (#33/#34). False when logged out and for the service role.';

-- Raises 42501 unless the caller has one of the roles; returns their id.
create function public.staff_assert(p_roles public.staff_role[])
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (
    select 1 from public.dev_users d where d.user_id = v_uid and d.role = any (p_roles)
  ) then
    raise exception 'staff role required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.staff_assert(public.staff_role[]) from public;

-- dev_assert() (#33) = any staff role since #34: the tag functions and the profile search use it,
-- and mods may tag and search. Dev-only functions call staff_assert('{owner,dev}') instead.
create or replace function public.dev_assert()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public.staff_assert('{owner,dev,head_mod,mod}');
end;
$$;

revoke all on function public.dev_assert() from public;

-- Mods and head mods can't act on staff; only the owner acts on the owner. Self is fine here
-- (moderating your own profile); functions that must not target yourself check that themselves.
create function public.dev_check_target(p_actor uuid, p_target uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_role public.staff_role;
  v_target_role public.staff_role;
begin
  if p_actor = p_target then
    return;
  end if;
  select d.role into v_actor_role from public.dev_users d where d.user_id = p_actor;
  select d.role into v_target_role from public.dev_users d where d.user_id = p_target;
  if v_target_role is null then
    return;
  end if;
  if v_target_role = 'owner' or v_actor_role not in ('owner', 'dev') then
    raise exception 'target_is_staff' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.dev_check_target(uuid, uuid) from public;

-- For admin-API actions the app runs itself (Supabase Auth, Storage, ListenBrainz): a dev-checked
-- way to write their audit row. Only these actions; everything else logs inside its own function.
create function public.dev_log_action(p_action text, p_target_user uuid, p_details jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
begin
  if p_action is null or p_action not in (
    'account.resend_verification',
    'account.delete_failed',
    'listenbrainz.sync'
  ) then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  perform public.dev_log(v_actor, p_action, p_target_user, p_details);
end;
$$;

revoke all on function public.dev_log_action(text, uuid, jsonb) from public;
grant execute on function public.dev_log_action(text, uuid, jsonb) to authenticated;

-- Staff list and role management --------------------------------------------------------------

create function public.dev_list_staff()
returns table (
  user_id uuid,
  username text,
  nickname text,
  avatar_path text,
  role public.staff_role,
  granted_at timestamptz,
  granted_by_username text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.dev_assert();
  return query
    select
      d.user_id,
      p.username::text,
      p.nickname,
      p.avatar_path,
      d.role,
      d.granted_at,
      g.username::text
    from public.dev_users d
    join public.profiles p on p.id = d.user_id
    left join public.profiles g on g.id = d.granted_by
    order by array_position('{owner,dev,head_mod,mod}'::public.staff_role[], d.role),
      d.granted_at, d.user_id;
end;
$$;

revoke all on function public.dev_list_staff() from public;
grant execute on function public.dev_list_staff() to authenticated;

-- The owner grants dev, head_mod or mod; a head mod only mod (and can't change a dev or head mod
-- into a mod). Changing someone's role is a grant of the new one. Errors: P0001 `invalid_role`,
-- `role_not_allowed`, `cannot_target_self`, `already_has_role`, `user_not_verified`,
-- `user_suspended`; P0002 `profile_not_found`.
create function public.dev_grant_role(p_user_id uuid, p_role public.staff_role)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,head_mod}');
  v_actor_role public.staff_role;
  v_current public.staff_role;
  v_user auth.users;
begin
  if p_role is null or p_role = 'owner' then
    raise exception 'invalid_role' using errcode = 'P0001';
  end if;
  if p_user_id = v_actor then
    raise exception 'cannot_target_self' using errcode = 'P0001';
  end if;
  select d.role into v_actor_role from public.dev_users d where d.user_id = v_actor;

  perform public.dev_lock_profile(p_user_id);
  select d.role into v_current from public.dev_users d where d.user_id = p_user_id for update;

  if v_current = 'owner'
    or (v_actor_role = 'head_mod' and (p_role <> 'mod' or coalesce(v_current, 'mod') <> 'mod'))
  then
    raise exception 'role_not_allowed' using errcode = 'P0001';
  end if;
  if v_current = p_role then
    raise exception 'already_has_role' using errcode = 'P0001';
  end if;

  select * into v_user from auth.users u where u.id = p_user_id;
  if v_user.email_confirmed_at is null then
    raise exception 'user_not_verified' using errcode = 'P0001';
  end if;
  if v_user.banned_until > now() then
    raise exception 'user_suspended' using errcode = 'P0001';
  end if;

  insert into public.dev_users (user_id, role, granted_by, granted_at)
  values (p_user_id, p_role, v_actor, now())
  on conflict (user_id) do update
    set role = excluded.role, granted_by = excluded.granted_by, granted_at = excluded.granted_at;

  perform public.dev_log(v_actor, 'staff_role.grant', p_user_id, jsonb_build_object(
    'role', p_role, 'previous_role', v_current
  ));
end;
$$;

revoke all on function public.dev_grant_role(uuid, public.staff_role) from public;
grant execute on function public.dev_grant_role(uuid, public.staff_role) to authenticated;

-- Errors: P0001 `cannot_target_self`, `not_staff`, `role_not_allowed`.
create function public.dev_revoke_role(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,head_mod}');
  v_actor_role public.staff_role;
  v_current public.staff_role;
begin
  if p_user_id = v_actor then
    raise exception 'cannot_target_self' using errcode = 'P0001';
  end if;
  select d.role into v_actor_role from public.dev_users d where d.user_id = v_actor;
  select d.role into v_current from public.dev_users d where d.user_id = p_user_id for update;

  if v_current is null then
    raise exception 'not_staff' using errcode = 'P0001';
  end if;
  if v_current = 'owner' or (v_actor_role = 'head_mod' and v_current <> 'mod') then
    raise exception 'role_not_allowed' using errcode = 'P0001';
  end if;

  delete from public.dev_users d where d.user_id = p_user_id;
  perform public.dev_log(v_actor, 'staff_role.revoke', p_user_id, jsonb_build_object(
    'role', v_current
  ));
end;
$$;

revoke all on function public.dev_revoke_role(uuid) from public;
grant execute on function public.dev_revoke_role(uuid) to authenticated;

-- Suspensions ----------------------------------------------------------------------------------

create table public.account_suspensions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text not null
    check (char_length(reason) between 1 and 300 and reason = btrim(reason)
      and reason !~ '[[:cntrl:]]'),
  -- Null = until lifted. auth.users.banned_until is what actually blocks the login.
  until timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.account_suspensions is
  'Why and until when a user is suspended (#34). The ban itself is auth.users.banned_until. Read through dev_user_details().';

alter table public.account_suspensions enable row level security;
-- No policies and no API grants: only the dev functions read and write it.
grant all on public.account_suspensions to service_role;

-- Whether a user is banned right now. Used by the profiles policy and the fan search.
create function public.profile_is_hidden(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u where u.id = p_user_id and u.banned_until > now()
  );
$$;

comment on function public.profile_is_hidden(uuid) is
  'True while the user is suspended (auth.users.banned_until in the future, #34): their profile is hidden.';

revoke all on function public.profile_is_hidden(uuid) from public;
grant execute on function public.profile_is_hidden(uuid) to anon, authenticated, service_role;

drop policy "Profiles are viewable by everyone" on public.profiles;

create policy "Profiles are viewable by everyone unless suspended"
  on public.profiles for select
  to anon, authenticated
  using (
    not public.profile_is_hidden(id)
    or id = (select auth.uid())
    or (select public.staff_role()) is not null
  );

-- Ends every session of the user (refresh tokens go with them). An access token that was already
-- handed out stays valid until it expires (up to an hour).
create function public.dev_end_sessions(p_user_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.sessions s where s.user_id = p_user_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.dev_end_sessions(uuid) from public;

-- Locks the auth user and checks the dev-only target rules: not yourself, not staff.
create function public.dev_lock_user(p_actor uuid, p_user_id uuid, p_allow_self boolean)
returns auth.users
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user auth.users;
begin
  select * into v_user from auth.users u where u.id = p_user_id for update;
  if v_user.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if p_user_id = p_actor and not p_allow_self then
    raise exception 'cannot_target_self' using errcode = 'P0001';
  end if;
  if p_user_id <> p_actor and exists (select 1 from public.dev_users d where d.user_id = p_user_id)
  then
    raise exception 'target_is_staff' using errcode = 'P0001';
  end if;
  return v_user;
end;
$$;

revoke all on function public.dev_lock_user(uuid, uuid, boolean) from public;

-- Suspend: p_until null = until lifted (Auth gets a ban of 100 years, like the admin API's
-- "876000h"). Logs the user out everywhere. Staff can't be suspended (remove the role first).
-- Errors: P0001 `cannot_target_self`, `target_is_staff`, `invalid_until`, `invalid_reason`;
-- P0002 `user_not_found`.
create function public.dev_suspend_user(p_user_id uuid, p_until timestamptz, p_reason text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_reason text := regexp_replace(btrim(coalesce(p_reason, '')), '\s+', ' ', 'g');
  v_user auth.users;
  v_banned timestamptz;
  v_sessions integer;
begin
  v_user := public.dev_lock_user(v_actor, p_user_id, false);
  if p_until is not null and p_until <= now() then
    raise exception 'invalid_until' using errcode = 'P0001';
  end if;
  if char_length(v_reason) not between 1 and 300 or v_reason ~ '[[:cntrl:]]' then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;

  v_banned := coalesce(p_until, now() + interval '100 years');
  update auth.users u set banned_until = v_banned, updated_at = now() where u.id = p_user_id;
  v_sessions := public.dev_end_sessions(p_user_id);

  insert into public.account_suspensions (user_id, reason, until, created_by, created_at)
  values (p_user_id, v_reason, p_until, v_actor, now())
  on conflict (user_id) do update
    set reason = excluded.reason, until = excluded.until, created_by = excluded.created_by,
      created_at = excluded.created_at;

  perform public.dev_log(v_actor, 'account.suspend', p_user_id, jsonb_build_object(
    'until', p_until,
    'reason', v_reason,
    'previous_banned_until', v_user.banned_until,
    'sessions_ended', v_sessions
  ));
  return v_banned;
end;
$$;

revoke all on function public.dev_suspend_user(uuid, timestamptz, text) from public;
grant execute on function public.dev_suspend_user(uuid, timestamptz, text) to authenticated;

-- Errors: P0001 `not_suspended`; P0002 `user_not_found`.
create function public.dev_lift_suspension(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_user auth.users;
begin
  v_user := public.dev_lock_user(v_actor, p_user_id, false);
  -- An ended timed ban keeps its account_suspensions row (shown as ended) until the next suspend.
  if v_user.banned_until is null or v_user.banned_until <= now() then
    raise exception 'not_suspended' using errcode = 'P0001';
  end if;

  update auth.users u set banned_until = null, updated_at = now() where u.id = p_user_id;
  delete from public.account_suspensions s where s.user_id = p_user_id;

  perform public.dev_log(v_actor, 'account.unsuspend', p_user_id, jsonb_build_object(
    'banned_until', v_user.banned_until
  ));
end;
$$;

revoke all on function public.dev_lift_suspension(uuid) from public;
grant execute on function public.dev_lift_suspension(uuid) to authenticated;

-- Errors: P0001 `cannot_target_self`, `target_is_staff`; P0002 `user_not_found`.
create function public.dev_sign_out_everywhere(p_user_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_sessions integer;
begin
  perform public.dev_lock_user(v_actor, p_user_id, false);
  v_sessions := public.dev_end_sessions(p_user_id);
  perform public.dev_log(v_actor, 'account.sign_out_everywhere', p_user_id, jsonb_build_object(
    'sessions_ended', v_sessions
  ));
  return v_sessions;
end;
$$;

revoke all on function public.dev_sign_out_everywhere(uuid) from public;
grant execute on function public.dev_sign_out_everywhere(uuid) to authenticated;

-- Checks a delete before the app runs it with the admin API (storage files, then the auth user)
-- and writes the log row first: after the delete the user's id can't be referenced anymore.
-- p_confirm = the username typed by the dev. Returns the email (for the app's messages).
-- Errors: P0001 `cannot_target_self`, `target_is_staff`, `confirm_mismatch`;
-- P0002 `user_not_found`.
create function public.dev_prepare_account_delete(p_user_id uuid, p_confirm text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_user auth.users;
  v_username text;
begin
  v_user := public.dev_lock_user(v_actor, p_user_id, false);
  select p.username::text into v_username from public.profiles p where p.id = p_user_id;
  if v_username is null or lower(btrim(coalesce(p_confirm, ''))) <> lower(v_username) then
    raise exception 'confirm_mismatch' using errcode = 'P0001';
  end if;

  perform public.dev_log(v_actor, 'account.delete', p_user_id, jsonb_build_object(
    'user_id', p_user_id,
    'username', v_username,
    'email', v_user.email,
    'created_at', v_user.created_at
  ));
  return v_user.email;
end;
$$;

revoke all on function public.dev_prepare_account_delete(uuid, text) from public;
grant execute on function public.dev_prepare_account_delete(uuid, text) to authenticated;

-- User details ---------------------------------------------------------------------------------

-- Everything the user page shows besides the public profile (owner + dev only). Never the
-- ListenBrainz token. Errors: P0002 `user_not_found`.
create function public.dev_user_details(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform public.staff_assert('{owner,dev}');

  select jsonb_build_object(
    'email', u.email,
    'pending_email', nullif(u.email_change, ''),
    'email_confirmed_at', u.email_confirmed_at,
    'confirmation_sent_at', u.confirmation_sent_at,
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'banned_until', u.banned_until,
    'sessions', (select count(*) from auth.sessions s where s.user_id = u.id),
    'role', (select d.role from public.dev_users d where d.user_id = u.id),
    'suspension', (
      select jsonb_build_object(
        'reason', s.reason,
        'until', s.until,
        'created_at', s.created_at,
        'created_by', (select p.username::text from public.profiles p where p.id = s.created_by)
      )
      from public.account_suspensions s
      where s.user_id = u.id
    ),
    'plays', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'source', x.source, 'count', x.n, 'first', x.first_at, 'last', x.last_at
      ) order by x.source), '[]'::jsonb)
      from (
        select pl.source, count(*) as n, min(pl.played_at) as first_at,
          max(pl.played_at) as last_at
        from public.plays pl
        where pl.user_id = u.id
        group by pl.source
      ) x
    ),
    'import_count', (select count(*) from public.listening_imports i where i.user_id = u.id),
    'imports', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id,
        'uploaded_at', i.uploaded_at,
        'export_end_date', i.export_end_date,
        'plays_imported', i.plays_imported
      ) order by i.uploaded_at desc), '[]'::jsonb)
      from (
        select * from public.listening_imports i
        where i.user_id = u.id
        order by i.uploaded_at desc
        limit 20
      ) i
    ),
    'spotify_export_requested_at', (
      select r.requested_at from public.spotify_export_requests r where r.user_id = u.id
    ),
    'listenbrainz', (
      select to_jsonb(c) - 'token' from public.listenbrainz_connections c where c.user_id = u.id
    ),
    'lastfm', (
      select jsonb_build_object('username', c.username, 'last_synced_at', c.last_synced_at)
      from public.lastfm_connections c
      where c.user_id = u.id
    )
  )
  into v_result
  from auth.users u
  where u.id = p_user_id;

  if v_result is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  return v_result;
end;
$$;

revoke all on function public.dev_user_details(uuid) from public;
grant execute on function public.dev_user_details(uuid) to authenticated;

-- Profile moderation (all staff) ---------------------------------------------------------------

-- Sets username, nickname and bio as given (the app normalizes them; null nickname/bio = empty).
-- The profiles checks still apply (23514), a taken username is 23505. Logs only what changed.
-- Errors: P0001 `target_is_staff`; P0002 `profile_not_found`. Returns whether anything changed.
create function public.dev_update_profile(
  p_user_id uuid,
  p_username text,
  p_nickname text,
  p_bio text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_old public.profiles;
  v_new public.profiles;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
begin
  perform public.dev_check_target(v_actor, p_user_id);
  perform public.dev_lock_profile(p_user_id);
  select * into v_old from public.profiles p where p.id = p_user_id;

  update public.profiles p
  set username = p_username,
      nickname = p_nickname,
      bio = p_bio
  where p.id = p_user_id
  returning * into v_new;

  if v_new.username::text is distinct from v_old.username::text then
    v_before := v_before || jsonb_build_object('username', v_old.username::text);
    v_after := v_after || jsonb_build_object('username', v_new.username::text);
  end if;
  if v_new.nickname is distinct from v_old.nickname then
    v_before := v_before || jsonb_build_object('nickname', v_old.nickname);
    v_after := v_after || jsonb_build_object('nickname', v_new.nickname);
  end if;
  if v_new.bio is distinct from v_old.bio then
    v_before := v_before || jsonb_build_object('bio', v_old.bio);
    v_after := v_after || jsonb_build_object('bio', v_new.bio);
  end if;

  if v_after = '{}'::jsonb then
    return false;
  end if;
  perform public.dev_log(v_actor, 'profile.update', p_user_id, jsonb_build_object(
    'before', v_before, 'after', v_after
  ));
  return true;
end;
$$;

revoke all on function public.dev_update_profile(uuid, text, text, text) from public;
grant execute on function public.dev_update_profile(uuid, text, text, text) to authenticated;

-- Clears the picture (`avatar`) or banner and returns the old Storage path; the app removes the
-- file with the admin client right after. Errors: P0001 `invalid_kind`, `no_image`,
-- `target_is_staff`; P0002 `profile_not_found`.
create function public.dev_remove_profile_image(p_user_id uuid, p_kind text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_path text;
begin
  if p_kind is null or p_kind not in ('avatar', 'banner') then
    raise exception 'invalid_kind' using errcode = 'P0001';
  end if;
  perform public.dev_check_target(v_actor, p_user_id);
  perform public.dev_lock_profile(p_user_id);

  if p_kind = 'avatar' then
    select p.avatar_path into v_path from public.profiles p where p.id = p_user_id;
    update public.profiles p set avatar_path = null where p.id = p_user_id;
  else
    select p.banner_path into v_path from public.profiles p where p.id = p_user_id;
    update public.profiles p set banner_path = null where p.id = p_user_id;
  end if;
  if v_path is null then
    raise exception 'no_image' using errcode = 'P0001';
  end if;

  perform public.dev_log(v_actor, 'profile.remove_image', p_user_id, jsonb_build_object(
    'kind', p_kind, 'path', v_path
  ));
  return v_path;
end;
$$;

revoke all on function public.dev_remove_profile_image(uuid, text) from public;
grant execute on function public.dev_remove_profile_image(uuid, text) to authenticated;

-- Special listener titles (all staff) ----------------------------------------------------------

create table public.profile_title_overrides (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  -- Emblem (and, without a label, the title) of this tier, 1-8 like LISTENER_TIERS.
  tier smallint not null check (tier between 1 and 8),
  -- Custom title text instead of the tier's name. Same rules as tag labels, up to 32 characters.
  label text check (
    label is null or (
      char_length(label) between 1 and 32
      and label = btrim(label)
      and label !~ '\s\s'
      and label !~ '[[:cntrl:]]'
    )
  ),
  set_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.profile_title_overrides is
  'Special listener title a staff member gave a profile (#34): shown instead of the earned lifetime title. Public read; written only by dev_set_listener_title / dev_clear_listener_title.';

alter table public.profile_title_overrides enable row level security;

create policy "Special listener titles are public"
  on public.profile_title_overrides for select
  to anon, authenticated
  using (true);

grant select on public.profile_title_overrides to anon, authenticated;
grant all on public.profile_title_overrides to service_role;

-- p_label null/blank = the tier's own name. Errors: P0001 `invalid_tier`, `target_is_staff`;
-- 23514 invalid label; P0002 `profile_not_found`. Returns whether anything changed.
create function public.dev_set_listener_title(p_user_id uuid, p_tier smallint, p_label text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_label text := nullif(public.normalize_profile_tag_label(p_label), '');
  v_old public.profile_title_overrides;
begin
  if p_tier is null or p_tier not between 1 and 8 then
    raise exception 'invalid_tier' using errcode = 'P0001';
  end if;
  perform public.dev_check_target(v_actor, p_user_id);
  perform public.dev_lock_profile(p_user_id);
  select * into v_old from public.profile_title_overrides o where o.profile_id = p_user_id;

  if v_old.profile_id is not null and v_old.tier = p_tier
    and v_old.label is not distinct from v_label
  then
    return false;
  end if;

  insert into public.profile_title_overrides (profile_id, tier, label, set_by, updated_at)
  values (p_user_id, p_tier, v_label, v_actor, now())
  on conflict (profile_id) do update
    set tier = excluded.tier, label = excluded.label, set_by = excluded.set_by,
      updated_at = excluded.updated_at;

  perform public.dev_log(v_actor, 'listener_title.set', p_user_id, jsonb_build_object(
    'before', case when v_old.profile_id is null then null
      else jsonb_build_object('tier', v_old.tier, 'label', v_old.label) end,
    'after', jsonb_build_object('tier', p_tier, 'label', v_label)
  ));
  return true;
end;
$$;

revoke all on function public.dev_set_listener_title(uuid, smallint, text) from public;
grant execute on function public.dev_set_listener_title(uuid, smallint, text) to authenticated;

-- Errors: P0001 `no_override`, `target_is_staff`; P0002 `profile_not_found`.
create function public.dev_clear_listener_title(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_old public.profile_title_overrides;
begin
  perform public.dev_check_target(v_actor, p_user_id);
  perform public.dev_lock_profile(p_user_id);
  delete from public.profile_title_overrides o where o.profile_id = p_user_id returning * into v_old;
  if v_old.profile_id is null then
    raise exception 'no_override' using errcode = 'P0001';
  end if;
  perform public.dev_log(v_actor, 'listener_title.clear', p_user_id, jsonb_build_object(
    'tier', v_old.tier, 'label', v_old.label
  ));
end;
$$;

revoke all on function public.dev_clear_listener_title(uuid) from public;
grant execute on function public.dev_clear_listener_title(uuid) to authenticated;

-- Unverified sign-ups (owner + dev) ------------------------------------------------------------

-- Sign-ups that never confirmed their email, oldest first. `released` = the username was already
-- freed (it's the fan_<12 hex> placeholder). total_matches = count before limit/offset.
create function public.dev_list_unverified(p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid,
  username text,
  email text,
  created_at timestamptz,
  confirmation_sent_at timestamptz,
  released boolean,
  total_matches integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.staff_assert('{owner,dev}');
  return query
    select
      p.id,
      p.username::text,
      u.email::text,
      u.created_at,
      u.confirmation_sent_at,
      p.username::text = 'fan_' || left(replace(p.id::text, '-', ''), 12),
      (count(*) over ())::integer
    from public.profiles p
    join auth.users u on u.id = p.id
    where u.email_confirmed_at is null
    order by u.created_at, p.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.dev_list_unverified(integer, integer) from public;
grant execute on function public.dev_list_unverified(integer, integer) to authenticated;

-- Frees the username of an unverified sign-up: it becomes the same fan_<12 hex> placeholder the
-- sign-up trigger (#15) uses, which they can change after verifying. Returns the new username.
-- Errors: P0001 `user_verified`, `already_released`; P0002 `user_not_found`.
create function public.dev_release_username(p_user_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_user auth.users;
  v_old text;
  v_new text := 'fan_' || left(replace(p_user_id::text, '-', ''), 12);
begin
  select * into v_user from auth.users u where u.id = p_user_id for update;
  if v_user.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if v_user.email_confirmed_at is not null then
    raise exception 'user_verified' using errcode = 'P0001';
  end if;
  perform public.dev_lock_profile(p_user_id);
  select p.username::text into v_old from public.profiles p where p.id = p_user_id;
  if v_old = v_new then
    raise exception 'already_released' using errcode = 'P0001';
  end if;

  update public.profiles p set username = v_new where p.id = p_user_id;
  perform public.dev_log(v_actor, 'profile.release_username', p_user_id, jsonb_build_object(
    'before', v_old, 'after', v_new
  ));
  return v_new;
end;
$$;

revoke all on function public.dev_release_username(uuid) from public;
grant execute on function public.dev_release_username(uuid) to authenticated;

-- Listening data (owner + dev) -----------------------------------------------------------------

-- `reset_run`: drop a stuck sync run (export or paged) so the next sync starts a fresh one (it
-- reuses a ListenBrainz export that's still available); also clears the error.
-- `clear_error`: forget the last error, so the daily sync tries this user again.
-- Errors: P0001 `invalid_action`, `nothing_to_do`; P0002 `not_connected`.
create function public.dev_fix_listenbrainz(p_user_id uuid, p_action text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_old public.listenbrainz_connections;
begin
  if p_action is null or p_action not in ('reset_run', 'clear_error') then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  select * into v_old from public.listenbrainz_connections c where c.user_id = p_user_id for update;
  if v_old.user_id is null then
    raise exception 'not_connected' using errcode = 'P0002';
  end if;

  if p_action = 'reset_run' then
    if v_old.sync_mode is null and v_old.sync_error is null then
      raise exception 'nothing_to_do' using errcode = 'P0001';
    end if;
    update public.listenbrainz_connections c
    set sync_mode = null, sync_window_from = null, sync_window_to = null, sync_cursor = null,
      sync_total = null, sync_done = 0, export_id = null, export_status = null,
      export_progress = null, export_month = null, sync_error = null
    where c.user_id = p_user_id;
  else
    if v_old.sync_error is null then
      raise exception 'nothing_to_do' using errcode = 'P0001';
    end if;
    update public.listenbrainz_connections c set sync_error = null where c.user_id = p_user_id;
  end if;

  perform public.dev_log(v_actor, 'listenbrainz.' || p_action, p_user_id, jsonb_build_object(
    'before', jsonb_build_object(
      'sync_mode', v_old.sync_mode,
      'export_id', v_old.export_id,
      'export_status', v_old.export_status,
      'export_month', v_old.export_month,
      'sync_error', v_old.sync_error
    )
  ));
end;
$$;

revoke all on function public.dev_fix_listenbrainz(uuid, text) from public;
grant execute on function public.dev_fix_listenbrainz(uuid, text) to authenticated;

-- Deletes the user's plays of one source. Spotify file: also its upload history (so "data up to"
-- is right); the user uploads again to redo it. ListenBrainz: the import counter is reset; with
-- p_redo the sync state is reset too, so the next sync imports the whole history again.
-- Returns the number of plays deleted. Errors: P0001 `redo_not_supported`; P0002
-- `profile_not_found`.
create function public.dev_delete_plays(
  p_user_id uuid,
  p_source public.play_source,
  p_redo boolean default false
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_plays integer;
  v_imports integer := 0;
begin
  if coalesce(p_redo, false) and p_source is distinct from 'listenbrainz' then
    raise exception 'redo_not_supported' using errcode = 'P0001';
  end if;
  perform public.dev_lock_profile(p_user_id);

  delete from public.plays pl where pl.user_id = p_user_id and pl.source = p_source;
  get diagnostics v_plays = row_count;

  if p_source = 'spotify_file' then
    delete from public.listening_imports i where i.user_id = p_user_id;
    get diagnostics v_imports = row_count;
  elsif p_source = 'listenbrainz' then
    update public.listenbrainz_connections c
    set plays_imported = 0
    where c.user_id = p_user_id;
    if coalesce(p_redo, false) then
      update public.listenbrainz_connections c
      set synced_until = null, last_synced_at = null, sync_mode = null, sync_window_from = null,
        sync_window_to = null, sync_cursor = null, sync_total = null, sync_done = 0,
        export_id = null, export_status = null, export_progress = null, export_month = null,
        sync_error = null
      where c.user_id = p_user_id;
    end if;
  end if;

  perform public.dev_log(
    v_actor,
    case when coalesce(p_redo, false) then 'plays.redo' else 'plays.delete' end,
    p_user_id,
    jsonb_build_object('source', p_source, 'plays', v_plays, 'imports', v_imports)
  );
  return v_plays;
end;
$$;

revoke all on function public.dev_delete_plays(uuid, public.play_source, boolean) from public;
grant execute on function public.dev_delete_plays(uuid, public.play_source, boolean)
  to authenticated;

-- Searches -------------------------------------------------------------------------------------

-- Fan search (#31): suspended users are left out too. Same signature and body otherwise.
create or replace function public.search_profiles(
  p_query text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  nickname text,
  avatar_path text,
  total_matches integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with input as (
    select
      lower(regexp_replace(regexp_replace(btrim(coalesce(p_query, '')), '^@+', ''), '\s+', ' ', 'g')) as q
  ),
  query as (
    select
      q,
      replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from input
    where char_length(q) between 2 and 50
  ),
  matches as (
    select
      p.id,
      p.username::text as username,
      p.nickname,
      p.avatar_path,
      case
        when lower(p.username::text) = query.q then 0
        when lower(p.nickname) = query.q then 1
        when lower(p.username::text) like query.pattern || '%' then 2
        when lower(p.nickname) like query.pattern || '%'
          or lower(p.nickname) like '% ' || query.pattern || '%' then 3
        else 4
      end as rank
    from public.profiles p
    cross join query
    join auth.users u on u.id = p.id
    where u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
      and (
        lower(p.username::text) like '%' || query.pattern || '%'
        or lower(p.nickname) like '%' || query.pattern || '%'
      )
  )
  select
    m.id,
    m.username,
    m.nickname,
    m.avatar_path,
    (count(*) over ())::integer as total_matches
  from matches m
  order by m.rank, char_length(m.username), lower(m.username), m.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Dev search (#33) gets the staff role and whether the user is suspended. New return columns, so
-- drop and create.
drop function public.dev_search_profiles(text, integer);

create function public.dev_search_profiles(p_query text, p_limit integer default 20)
returns table (
  id uuid,
  username text,
  nickname text,
  avatar_path text,
  verified boolean,
  suspended boolean,
  role public.staff_role,
  tag_count integer,
  total_matches integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.dev_assert();

  return query
  with input as (
    select lower(regexp_replace(
      regexp_replace(btrim(coalesce(p_query, '')), '^@+', ''), '\s+', ' ', 'g'
    )) as q
  ),
  query as (
    select
      i.q,
      replace(replace(replace(i.q, '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from input i
    where char_length(i.q) between 2 and 50
  ),
  matches as (
    select
      p.id,
      p.username::text as username,
      p.nickname,
      p.avatar_path,
      (u.email_confirmed_at is not null) as verified,
      coalesce(u.banned_until > now(), false) as suspended,
      case
        when lower(p.username::text) = query.q then 0
        when lower(p.nickname) = query.q then 1
        when lower(p.username::text) like query.pattern || '%' then 2
        when lower(p.nickname) like query.pattern || '%'
          or lower(p.nickname) like '% ' || query.pattern || '%' then 3
        else 4
      end as rank
    from public.profiles p
    cross join query
    left join auth.users u on u.id = p.id
    where lower(p.username::text) like '%' || query.pattern || '%'
      or lower(p.nickname) like '%' || query.pattern || '%'
  )
  select
    m.id,
    m.username,
    m.nickname,
    m.avatar_path,
    m.verified,
    m.suspended,
    (select d.role from public.dev_users d where d.user_id = m.id),
    (select count(*) from public.profile_tags t where t.profile_id = m.id)::integer,
    (count(*) over ())::integer
  from matches m
  order by m.rank, char_length(m.username), lower(m.username), m.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

comment on function public.dev_search_profiles(text, integer) is
  'Staff only (#33/#34): profiles whose username or nickname contains p_query, unverified and suspended ones included, best matches first, with their role and tag count.';

revoke all on function public.dev_search_profiles(text, integer) from public;
grant execute on function public.dev_search_profiles(text, integer) to authenticated;
