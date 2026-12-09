-- Dev panel dashboard, audit log viewer and site switches (#36). Owner + devs only (Ryan,
-- 2026-12-09), like the content tools of #35.
--
--   * `site_settings`: one row with the feature switches (sign-ups, Spotify uploads) and the
--     site-wide announcement banner. Public read (the site needs them on every page); written only
--     by `dev_set_feature` / `dev_update_announcement`, which log to `dev_audit_log`.
--   * The switches are enforced here too, not only in the app: a trigger on `auth.users` stops
--     self sign-ups while sign-ups are off, and the insert policies of `plays` / `listening_imports`
--     refuse Spotify file plays while uploads are off. Users created without a username (Supabase
--     dashboard, invites) still go through, and the ListenBrainz sync (service role) is unaffected.
--   * `cron_runs`: one row per run of a scheduled job (start, end, result), written by the cron
--     route with the service role; the dashboard shows the last one.
--   * `dev_dashboard()`: the numbers + recent problems in one jsonb. `dev_audit_log_page()` and
--     `dev_audit_log_filters()`: the audit log with usernames, filtered and paged.
--
-- Safe for the code on `main`: both switches start on, so the trigger and the new policies let
-- through exactly what they did before; everything else is new.

-- Site settings ----------------------------------------------------------------------------------

create table public.site_settings (
  -- Always one row (id = true).
  id boolean primary key default true check (id),
  signups_enabled boolean not null default true,
  spotify_uploads_enabled boolean not null default true,
  announcement_enabled boolean not null default false,
  -- Kept when the banner is turned off, so it can be turned on again with the same text.
  announcement_text text check (
    announcement_text is null
    or (
      char_length(announcement_text) between 1 and 200
      and announcement_text = btrim(announcement_text)
      and announcement_text !~ '[[:cntrl:]]'
    )
  ),
  updated_at timestamptz not null default now(),
  constraint site_settings_announcement_text check (
    not announcement_enabled or announcement_text is not null
  )
);

comment on table public.site_settings is
  'Feature switches and the announcement banner (#36). One row; public read; written only by dev_set_feature and dev_update_announcement.';

insert into public.site_settings (id) values (true);

alter table public.site_settings enable row level security;

create policy "Anyone can read the site settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

grant select on public.site_settings to anon, authenticated;
grant all on public.site_settings to service_role;

-- Whether a feature is switched on: `signups` or `spotify_uploads`. True when the row is missing,
-- so a broken settings row never locks the site; unknown names raise.
create function public.feature_enabled(p_feature text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.site_settings;
begin
  if p_feature not in ('signups', 'spotify_uploads') then
    raise exception 'unknown_feature' using errcode = '22023';
  end if;
  select * into v_settings from public.site_settings where id;
  if not found then
    return true;
  end if;
  return case p_feature
    when 'signups' then v_settings.signups_enabled
    else v_settings.spotify_uploads_enabled
  end;
end;
$$;

revoke all on function public.feature_enabled(text) from public;
grant execute on function public.feature_enabled(text) to anon, authenticated, service_role;

-- Sign-ups: GoTrue inserts into auth.users; the sign-up form always sends a username (#15), the
-- dashboard and invites don't. Raising here makes GoTrue answer "Database error saving new user";
-- the app checks the switch first and shows its own message.
create function public.block_closed_signups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ? 'username' and not public.feature_enabled('signups') then
    raise exception 'signups_closed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.block_closed_signups() from public, anon, authenticated;

create trigger before_auth_user_created_check_signups
  before insert on auth.users
  for each row execute function public.block_closed_signups();

-- Spotify uploads: users write their own file plays and import rows (#20); the ListenBrainz sync
-- uses the service role and isn't affected.
drop policy "Users can add their own plays" on public.plays;
create policy "Users can add their own plays"
  on public.plays for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (source <> 'spotify_file' or (select public.feature_enabled('spotify_uploads')))
  );

drop policy "Users can add their own imports" on public.listening_imports;
create policy "Users can add their own imports"
  on public.listening_imports for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id and (select public.feature_enabled('spotify_uploads'))
  );

-- Turns a feature on or off. Returns whether anything changed (no audit row when not).
create function public.dev_set_feature(p_feature text, p_enabled boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_count integer;
begin
  if p_feature not in ('signups', 'spotify_uploads') or p_enabled is null then
    raise exception 'unknown_feature' using errcode = '22023';
  end if;
  update public.site_settings
  set signups_enabled = case when p_feature = 'signups' then p_enabled else signups_enabled end,
      spotify_uploads_enabled = case
        when p_feature = 'spotify_uploads' then p_enabled else spotify_uploads_enabled
      end,
      updated_at = now()
  where id
    and case p_feature
      when 'signups' then signups_enabled
      else spotify_uploads_enabled
    end is distinct from p_enabled;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    return false;
  end if;
  perform public.dev_log(
    v_actor,
    case when p_enabled then 'feature.enable' else 'feature.disable' end,
    null,
    jsonb_build_object('feature', p_feature)
  );
  return true;
end;
$$;

revoke all on function public.dev_set_feature(text, boolean) from public;
grant execute on function public.dev_set_feature(text, boolean) to authenticated;

-- Saves the banner: on/off + text (1-200 characters after trimming and collapsing whitespace; an
-- empty text is allowed only while it's off). Errors: 23514 `announcement_text_required`,
-- `invalid_announcement_text`. Returns whether anything changed.
create function public.dev_update_announcement(p_enabled boolean, p_text text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_text text := nullif(public.normalize_content_text(p_text), '');
  v_old public.site_settings;
  v_diff jsonb;
begin
  if p_enabled is null then
    raise exception 'announcement_text_required' using errcode = '23514';
  end if;
  if v_text is not null then
    perform public.content_text_check(v_text, 200, 'invalid_announcement_text');
  elsif p_enabled then
    raise exception 'announcement_text_required' using errcode = '23514';
  end if;

  select * into v_old from public.site_settings where id for update;
  v_diff := public.dev_diff(
    jsonb_build_object('enabled', v_old.announcement_enabled, 'text', v_old.announcement_text),
    jsonb_build_object('enabled', p_enabled, 'text', v_text)
  );
  if v_diff is null then
    return false;
  end if;

  update public.site_settings
  set announcement_enabled = p_enabled, announcement_text = v_text, updated_at = now()
  where id;
  perform public.dev_log(v_actor, 'announcement.update', null, v_diff);
  return true;
end;
$$;

revoke all on function public.dev_update_announcement(boolean, text) from public;
grant execute on function public.dev_update_announcement(boolean, text) to authenticated;

-- Cron runs --------------------------------------------------------------------------------------

create table public.cron_runs (
  id bigint generated always as identity primary key,
  job text not null check (job ~ '^[a-z0-9-]{1,40}$'),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- running: not finished (yet; a run that hit the time limit stays here). partial: finished, but
  -- some users failed or didn't get their turn. error: the run itself failed.
  status text not null default 'running' check (status in ('running', 'ok', 'partial', 'error')),
  summary jsonb,
  error text check (char_length(error) <= 500),
  constraint cron_runs_finished check ((status = 'running') = (finished_at is null))
);

comment on table public.cron_runs is
  'One row per scheduled job run (#36), written by the cron routes with the service role; shown on the dev dashboard.';

create index cron_runs_job_started_idx on public.cron_runs (job, started_at desc);

alter table public.cron_runs enable row level security;
-- No policies: only the service role (cron routes) and the SECURITY DEFINER dashboard read it.
grant all on public.cron_runs to service_role;

-- Dashboard --------------------------------------------------------------------------------------

-- Everything the dashboard shows, in one call. Days are Europe/Amsterdam days, like /stats.
create function public.dev_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_today date := (now() at time zone 'Europe/Amsterdam')::date;
  v_result jsonb;
begin
  select jsonb_build_object(
    'generated_at', now(),
    'users', (
      select jsonb_build_object(
        'total', count(*),
        'verified', count(*) filter (where u.email_confirmed_at is not null),
        'suspended', count(*) filter (where u.banned_until > now()),
        'last_7_days', count(*) filter (
          where (u.created_at at time zone 'Europe/Amsterdam')::date > v_today - 7
        )
      )
      from auth.users u
      join public.profiles p on p.id = u.id
    ),
    'signups_per_day', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(c.count, 0)) order by d.day)
      from (
        select g::date as day
        from generate_series((v_today - 29)::timestamp, v_today::timestamp, interval '1 day') g
      ) d
      left join (
        select (u.created_at at time zone 'Europe/Amsterdam')::date as day, count(*) as count
        from auth.users u
        join public.profiles p on p.id = u.id
        where u.created_at >= (v_today - 30)::timestamp at time zone 'Europe/Amsterdam'
        group by 1
      ) c on c.day = d.day
    ),
    'spotify', (
      select jsonb_build_object(
        'uploads', count(*),
        'users', count(distinct i.user_id),
        'last_7_days', count(*) filter (where i.uploaded_at > now() - interval '7 days'),
        'last_upload_at', max(i.uploaded_at)
      )
      from public.listening_imports i
    ),
    'plays', (
      select jsonb_build_object(
        'total', count(*),
        'spotify_file', count(*) filter (where pl.source = 'spotify_file'),
        'listenbrainz', count(*) filter (where pl.source = 'listenbrainz'),
        'other', count(*) filter (where pl.source not in ('spotify_file', 'listenbrainz'))
      )
      from public.plays pl
    ),
    'listenbrainz', (
      select jsonb_build_object(
        'connections', count(*),
        'token_invalid', count(*) filter (where c.sync_error = 'token_invalid'),
        'failed', count(*) filter (where c.sync_error = 'failed'),
        'waiting_on_export', count(*) filter (
          where c.sync_mode = 'export' and c.export_status in ('waiting', 'in_progress')
        ),
        'never_synced', count(*) filter (where c.last_synced_at is null)
      )
      from public.listenbrainz_connections c
    ),
    'last_cron_run', (
      select jsonb_build_object(
        'id', r.id, 'job', r.job, 'started_at', r.started_at, 'finished_at', r.finished_at,
        'status', r.status, 'summary', r.summary, 'error', r.error
      )
      from public.cron_runs r
      where r.job = 'listenbrainz-sync'
      order by r.started_at desc
      limit 1
    ),
    'problems', jsonb_build_object(
      'cron_runs', coalesce((
        select jsonb_agg(x order by x ->> 'started_at' desc)
        from (
          select jsonb_build_object(
            'id', r.id, 'job', r.job, 'started_at', r.started_at, 'finished_at', r.finished_at,
            'status', r.status, 'summary', r.summary, 'error', r.error
          ) as x
          from public.cron_runs r
          where r.started_at > now() - interval '14 days'
            and (
              r.status in ('error', 'partial')
              or (r.status = 'running' and r.started_at < now() - interval '15 minutes')
            )
          order by r.started_at desc
          limit 10
        ) runs
      ), '[]'::jsonb),
      'listenbrainz', coalesce((
        select jsonb_agg(x order by x ->> 'last_synced_at' desc nulls last)
        from (
          select jsonb_build_object(
            'user_id', c.user_id, 'username', p.username, 'listenbrainz_user', c.username,
            'error', c.sync_error, 'last_synced_at', c.last_synced_at
          ) as x
          from public.listenbrainz_connections c
          join public.profiles p on p.id = c.user_id
          where c.sync_error is not null
          order by c.last_synced_at desc nulls last
          limit 20
        ) errors
      ), '[]'::jsonb),
      'audit', coalesce((
        select jsonb_agg(x order by (x ->> 'id')::bigint desc)
        from (
          select jsonb_build_object(
            'id', a.id, 'action', a.action, 'created_at', a.created_at, 'details', a.details,
            'target_user_id', a.target_user_id, 'target_username', tp.username
          ) as x
          from public.dev_audit_log a
          left join public.profiles tp on tp.id = a.target_user_id
          where a.action in ('account.delete_failed')
            and a.created_at > now() - interval '30 days'
          order by a.id desc
          limit 10
        ) failures
      ), '[]'::jsonb)
    )
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.dev_dashboard() from public;
grant execute on function public.dev_dashboard() to authenticated;

-- Audit log viewer -------------------------------------------------------------------------------

-- One page of the audit log, newest first, with usernames. Filters (all optional):
--   p_actor: who did it. p_action: an exact action (`account.suspend`) or a group ending in a dot
--   (`account.`). p_user: the username of the user it was done to, also matching deleted accounts
--   (their username stays in `details`). p_before: the id to continue below ("Older entries").
-- Returns at most p_limit (1-100) rows; ask for one more to know whether there is a next page.
create function public.dev_audit_log_page(
  p_actor uuid default null,
  p_action text default null,
  p_user text default null,
  p_before bigint default null,
  p_limit integer default 50
)
returns table (
  id bigint,
  created_at timestamptz,
  action text,
  actor_id uuid,
  actor_username text,
  target_user_id uuid,
  target_username text,
  details jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_action text := nullif(btrim(p_action), '');
  v_user text := lower(nullif(ltrim(btrim(p_user), '@'), ''));
begin
  return query
  select a.id, a.created_at, a.action, a.actor_id, ap.username::text, a.target_user_id,
    coalesce(tp.username::text, a.details ->> 'username'), a.details
  from public.dev_audit_log a
  left join public.profiles ap on ap.id = a.actor_id
  left join public.profiles tp on tp.id = a.target_user_id
  where (p_actor is null or a.actor_id = p_actor)
    and (
      v_action is null
      or a.action = v_action
      or (right(v_action, 1) = '.' and starts_with(a.action, v_action))
    )
    and (
      v_user is null
      or lower(tp.username::text) = v_user
      or (a.target_user_id is null and lower(a.details ->> 'username') = v_user)
    )
    and (p_before is null or a.id < p_before)
  order by a.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
end;
$$;

revoke all on function public.dev_audit_log_page(uuid, text, text, bigint, integer) from public;
grant execute on function public.dev_audit_log_page(uuid, text, text, bigint, integer)
  to authenticated;

-- Choices for the filters: everyone who has an audit row (former team members too) and every
-- action that occurs, sorted.
create function public.dev_audit_log_filters()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
begin
  return jsonb_build_object(
    'actors', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.actor_id, 'username', x.username)
        order by lower(x.username) nulls last)
      from (
        select distinct a.actor_id, p.username::text as username
        from public.dev_audit_log a
        left join public.profiles p on p.id = a.actor_id
        where a.actor_id is not null
      ) x
    ), '[]'::jsonb),
    'actions', coalesce((
      select jsonb_agg(x.action order by x.action)
      from (select distinct a.action from public.dev_audit_log a) x
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.dev_audit_log_filters() from public;
grant execute on function public.dev_audit_log_filters() to authenticated;
