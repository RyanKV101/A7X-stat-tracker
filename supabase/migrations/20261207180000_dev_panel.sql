-- #33 Dev panel with profile tags.
--
-- A hidden developer panel (`/dev`) for a small set of devs. This migration adds:
--   * `dev_users`: who has the dev role. Stored in the database, so the role isn't something the
--     UI decides. Nobody but the service role can read or change it through the API; `is_dev()`
--     tells the caller whether they're a dev.
--   * `profile_tags`: short labels a dev types themselves (e.g. "Founder", "Beta tester") with a
--     style from the theme. Public read (they show on profiles), never written directly: the only
--     way in is the `dev_*` functions below, which check the role on every call.
--   * `dev_audit_log`: one row per dev action (who, what, which user, when, details). Written only
--     by the `dev_*` functions, in the same transaction as the change, so a change can't happen
--     without its log row. Devs can read it (viewer in #36).
--   * `dev_search_profiles`: find any profile by username or nickname, unverified sign-ups too.
--
-- Errors the app maps to messages: 42501 = not a dev, P0002 `profile_not_found` /
-- `tag_not_found`, P0001 `tag_limit` / `tag_list_changed`, 23514 = invalid label,
-- 23505 = the profile already has that label.
--
-- Safe for the code on `main`: only new types, tables and functions.

-- Dev role -------------------------------------------------------------------------------------

create table public.dev_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  note text check (note is null or char_length(note) <= 200)
);

comment on table public.dev_users is
  'Users with the dev role (#33). Managed with SQL / the service role only; read through is_dev().';

alter table public.dev_users enable row level security;
-- No policies: anon and authenticated get nothing (and have no grants either).
grant all on public.dev_users to service_role;

create function public.is_dev()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dev_users d where d.user_id = (select auth.uid())
  );
$$;

comment on function public.is_dev() is
  'Whether the caller has the dev role (#33). False when logged out and for the service role.';

revoke all on function public.is_dev() from public;
grant execute on function public.is_dev() to anon, authenticated, service_role;

-- Raises 42501 unless the caller is a dev; returns their id. Only called from the dev_* functions
-- (they run as the owner, so no grants are needed).
create function public.dev_assert()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.dev_users d where d.user_id = v_uid) then
    raise exception 'dev role required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.dev_assert() from public;

-- Ryan's account is the first dev. Matched on the username (citext, so any casing); when it
-- doesn't exist nothing happens: add a dev by hand with
--   insert into public.dev_users (user_id) select id from public.profiles where username = '<name>';
insert into public.dev_users (user_id, note)
select p.id, 'Site owner (#33)'
from public.profiles p
where p.username = 'DevBat'
on conflict (user_id) do nothing;

-- Audit log ------------------------------------------------------------------------------------

create table public.dev_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  target_user_id uuid references auth.users (id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.dev_audit_log is
  'One row per dev action (#33): who, what (e.g. profile_tag.add), which user, details, when. Written only by the dev_* functions; viewer in #36.';

create index dev_audit_log_created_at_idx on public.dev_audit_log (created_at desc);
create index dev_audit_log_actor_idx on public.dev_audit_log (actor_id, created_at desc);
create index dev_audit_log_target_idx on public.dev_audit_log (target_user_id, created_at desc);

alter table public.dev_audit_log enable row level security;

create policy "Devs can read the audit log"
  on public.dev_audit_log for select
  to authenticated
  using ((select public.is_dev()));

grant select on public.dev_audit_log to authenticated;
grant all on public.dev_audit_log to service_role;

create function public.dev_log(
  p_actor uuid,
  p_action text,
  p_target_user uuid,
  p_details jsonb
)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.dev_audit_log (actor_id, action, target_user_id, details)
  values (p_actor, p_action, p_target_user, coalesce(p_details, '{}'::jsonb));
$$;

revoke all on function public.dev_log(uuid, text, uuid, jsonb) from public;

-- Profile tags ---------------------------------------------------------------------------------

create type public.profile_tag_style as enum ('gold', 'crimson', 'bone', 'outline', 'glow');

comment on type public.profile_tag_style is
  'Look of a profile tag (#33): theme colours only. Classes live in src/lib/dev/profile-tags.ts.';

create table public.profile_tags (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  label text not null,
  style public.profile_tag_style not null default 'gold',
  -- 0-based order on the profile; at most 6 tags (0-5). Deferred, so a reorder can swap them.
  position smallint not null check (position between 0 and 5),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Same rules as the app (src/lib/dev/profile-tags.ts): trimmed, single spaces, 1-24 characters,
  -- no control characters.
  constraint profile_tags_label_format check (
    char_length(label) between 1 and 24
    and label = btrim(label)
    and label !~ '\s\s'
    and label !~ '[[:cntrl:]]'
  ),
  constraint profile_tags_position_unique unique (profile_id, position)
    deferrable initially deferred
);

comment on table public.profile_tags is
  'Labels devs give a profile (#33), shown on the profile header. Public read; written only by the dev_* functions.';

create unique index profile_tags_label_unique on public.profile_tags (profile_id, lower(label));

alter table public.profile_tags enable row level security;

create policy "Profile tags are public"
  on public.profile_tags for select
  to anon, authenticated
  using (true);

-- Read only through the API: no insert/update/delete grants, every write goes through dev_*.
grant select on public.profile_tags to anon, authenticated;
grant all on public.profile_tags to service_role;

create function public.normalize_profile_tag_label(p_label text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(btrim(coalesce(p_label, '')), '\s+', ' ', 'g');
$$;

revoke all on function public.normalize_profile_tag_label(text) from public;

-- Locks the profile so tag changes on it run one after the other (positions stay 0..n-1).
create function public.dev_lock_profile(p_profile_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.profiles p where p.id = p_profile_id for update;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.dev_lock_profile(uuid) from public;

create function public.dev_add_profile_tag(
  p_profile_id uuid,
  p_label text,
  p_style public.profile_tag_style default 'gold'
)
returns setof public.profile_tags
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_count integer;
  v_tag public.profile_tags;
begin
  perform public.dev_lock_profile(p_profile_id);

  select count(*) into v_count from public.profile_tags t where t.profile_id = p_profile_id;
  if v_count >= 6 then
    raise exception 'tag_limit' using errcode = 'P0001';
  end if;

  insert into public.profile_tags (profile_id, label, style, position, created_by)
  values (
    p_profile_id,
    public.normalize_profile_tag_label(p_label),
    coalesce(p_style, 'gold'),
    v_count,
    v_actor
  )
  returning * into v_tag;

  perform public.dev_log(v_actor, 'profile_tag.add', p_profile_id, jsonb_build_object(
    'tag_id', v_tag.id, 'label', v_tag.label, 'style', v_tag.style, 'position', v_tag.position
  ));

  return query
    select * from public.profile_tags t where t.profile_id = p_profile_id order by t.position;
end;
$$;

create function public.dev_update_profile_tag(
  p_tag_id bigint,
  p_label text,
  p_style public.profile_tag_style
)
returns setof public.profile_tags
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_profile_id uuid;
  v_old public.profile_tags;
  v_new public.profile_tags;
begin
  select t.profile_id into v_profile_id from public.profile_tags t where t.id = p_tag_id;
  if v_profile_id is null then
    raise exception 'tag_not_found' using errcode = 'P0002';
  end if;
  perform public.dev_lock_profile(v_profile_id);

  -- Read again after the lock: another dev may have removed it in the meantime.
  select * into v_old from public.profile_tags t where t.id = p_tag_id;
  if v_old.id is null then
    raise exception 'tag_not_found' using errcode = 'P0002';
  end if;

  update public.profile_tags t
  set label = public.normalize_profile_tag_label(p_label),
      style = coalesce(p_style, t.style),
      updated_at = now()
  where t.id = p_tag_id
  returning * into v_new;

  if v_new.label is distinct from v_old.label or v_new.style is distinct from v_old.style then
    perform public.dev_log(v_actor, 'profile_tag.update', v_profile_id, jsonb_build_object(
      'tag_id', p_tag_id,
      'before', jsonb_build_object('label', v_old.label, 'style', v_old.style),
      'after', jsonb_build_object('label', v_new.label, 'style', v_new.style)
    ));
  end if;

  return query
    select * from public.profile_tags t where t.profile_id = v_profile_id order by t.position;
end;
$$;

create function public.dev_remove_profile_tag(p_tag_id bigint)
returns setof public.profile_tags
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_profile_id uuid;
  v_old public.profile_tags;
begin
  select t.profile_id into v_profile_id from public.profile_tags t where t.id = p_tag_id;
  if v_profile_id is null then
    raise exception 'tag_not_found' using errcode = 'P0002';
  end if;
  perform public.dev_lock_profile(v_profile_id);

  delete from public.profile_tags t where t.id = p_tag_id returning * into v_old;
  if v_old.id is null then
    raise exception 'tag_not_found' using errcode = 'P0002';
  end if;

  -- Close the gap: positions stay 0..n-1.
  update public.profile_tags t
  set position = r.new_position
  from (
    select x.id, (row_number() over (order by x.position) - 1)::smallint as new_position
    from public.profile_tags x
    where x.profile_id = v_profile_id
  ) r
  where t.id = r.id and t.position <> r.new_position;

  perform public.dev_log(v_actor, 'profile_tag.remove', v_profile_id, jsonb_build_object(
    'tag_id', v_old.id, 'label', v_old.label, 'style', v_old.style
  ));

  return query
    select * from public.profile_tags t where t.profile_id = v_profile_id order by t.position;
end;
$$;

-- p_tag_ids = every tag of the profile, in the new order. Anything else (a tag added or removed by
-- another dev in the meantime, duplicates) raises tag_list_changed.
create function public.dev_reorder_profile_tags(p_profile_id uuid, p_tag_ids bigint[])
returns setof public.profile_tags
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.dev_assert();
  v_before bigint[];
begin
  perform public.dev_lock_profile(p_profile_id);

  select coalesce(array_agg(t.id order by t.position), '{}')
  into v_before
  from public.profile_tags t
  where t.profile_id = p_profile_id;

  if p_tag_ids is null
    or cardinality(p_tag_ids) <> cardinality(v_before)
    or (select count(distinct x) from unnest(p_tag_ids) x) <> cardinality(v_before)
    or not (p_tag_ids <@ v_before)
  then
    raise exception 'tag_list_changed' using errcode = 'P0001';
  end if;

  if p_tag_ids <> v_before then
    update public.profile_tags t
    set position = (o.ord - 1)::smallint
    from unnest(p_tag_ids) with ordinality as o(id, ord)
    where t.id = o.id and t.position <> (o.ord - 1);

    perform public.dev_log(v_actor, 'profile_tag.reorder', p_profile_id, jsonb_build_object(
      'before', to_jsonb(v_before), 'after', to_jsonb(p_tag_ids)
    ));
  end if;

  return query
    select * from public.profile_tags t where t.profile_id = p_profile_id order by t.position;
end;
$$;

revoke all on function public.dev_add_profile_tag(uuid, text, public.profile_tag_style) from public;
revoke all on function public.dev_update_profile_tag(bigint, text, public.profile_tag_style) from public;
revoke all on function public.dev_remove_profile_tag(bigint) from public;
revoke all on function public.dev_reorder_profile_tags(uuid, bigint[]) from public;
grant execute on function public.dev_add_profile_tag(uuid, text, public.profile_tag_style)
  to authenticated;
grant execute on function public.dev_update_profile_tag(bigint, text, public.profile_tag_style)
  to authenticated;
grant execute on function public.dev_remove_profile_tag(bigint) to authenticated;
grant execute on function public.dev_reorder_profile_tags(uuid, bigint[]) to authenticated;

-- Dev profile search ---------------------------------------------------------------------------

-- Like search_profiles (#31), but for devs: unverified sign-ups are included (marked), and each
-- row says how many tags the profile has. Same normalising and ranking. Not logged (read only).
create function public.dev_search_profiles(p_query text, p_limit integer default 20)
returns table (
  id uuid,
  username text,
  nickname text,
  avatar_path text,
  verified boolean,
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
    (select count(*) from public.profile_tags t where t.profile_id = m.id)::integer,
    (count(*) over ())::integer
  from matches m
  order by m.rank, char_length(m.username), lower(m.username), m.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

comment on function public.dev_search_profiles(text, integer) is
  'Devs only (#33): profiles whose username or nickname contains p_query, unverified ones included, best matches first, with their tag count.';

revoke all on function public.dev_search_profiles(text, integer) from public;
grant execute on function public.dev_search_profiles(text, integer) to authenticated;
