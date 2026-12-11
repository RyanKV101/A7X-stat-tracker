-- #47 Dates that matter.
--
-- 1. `albums.release_date`: the full release date (until now only `release_year`). Optional:
--    Ryan fills it in per release in `/dev/discography/<id>` (Spotify's dates are often reissue
--    dates, so nothing is filled in here). Its year must be the release year.
-- 2. `dev_update_album` takes the date too (audit `album.update`, same as the other fields).
-- 3. `site_settings.anniversaries_enabled`: a switch on `/dev/site` for the 28 December tribute and
--    the album anniversaries. `feature_enabled` / `dev_set_feature` know 'anniversaries'.
--
-- Safe for the code on `main`: new nullable column, new switch defaulting to on, the two
-- functions keep their signatures and answers for the existing features. `dev_update_album` is
-- only used by `Development` (#35).

-- Release dates --------------------------------------------------------------------------------

alter table public.albums
  add column release_date date,
  add constraint albums_release_date_year check (
    release_date is null or extract(year from release_date)::integer = release_year
  );

comment on column public.albums.release_date is
  'Full release date (#47), optional; set in the dev panel. Its year must be release_year.';

drop function public.dev_update_album(bigint, text, public.album_type, integer, text);

-- Edits a release's title, type, year, release date and cover (slug + Spotify URI stay).
-- p_release_date null = no date. Returns whether anything changed. Errors: those of album_values,
-- 23514 `invalid_release_date` (year differs from the release year), P0002 `album_not_found`.
create function public.dev_update_album(
  p_id bigint,
  p_title text,
  p_album_type public.album_type,
  p_release_year integer,
  p_release_date date,
  p_cover_url text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_old public.albums;
  v_values jsonb;
  v_diff jsonb;
begin
  select * into v_old from public.albums a where a.id = p_id for update;
  if v_old.id is null then
    raise exception 'album_not_found' using errcode = 'P0002';
  end if;
  v_values := public.album_values(p_title, p_album_type, p_release_year, p_cover_url);
  if p_release_date is not null
    and extract(year from p_release_date)::integer is distinct from p_release_year then
    raise exception 'invalid_release_date' using errcode = '23514';
  end if;
  v_values := v_values || jsonb_build_object('release_date', p_release_date);
  v_diff := public.dev_diff(jsonb_build_object('title', v_old.title,
    'album_type', v_old.album_type, 'release_year', v_old.release_year,
    'release_date', v_old.release_date, 'cover_url', v_old.cover_url), v_values);
  if v_diff is null then
    return false;
  end if;
  update public.albums a
  set title = v_values ->> 'title',
      album_type = p_album_type,
      release_year = p_release_year,
      release_date = p_release_date,
      cover_url = v_values ->> 'cover_url',
      panel_edited_at = now()
  where a.id = p_id;
  perform public.dev_log(v_actor, 'album.update', null,
    jsonb_build_object('album_id', p_id, 'slug', v_old.slug) || v_diff);
  return true;
end;
$$;

revoke all on function public.dev_update_album(bigint, text, public.album_type, integer, date, text)
  from public;
grant execute on function public.dev_update_album(bigint, text, public.album_type, integer, date, text)
  to authenticated;

-- Anniversaries switch -------------------------------------------------------------------------

alter table public.site_settings
  add column anniversaries_enabled boolean not null default true;

-- Same as #36, plus 'anniversaries'. True when the row is missing; unknown names raise.
create or replace function public.feature_enabled(p_feature text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.site_settings;
begin
  if p_feature not in ('signups', 'spotify_uploads', 'anniversaries') then
    raise exception 'unknown_feature' using errcode = '22023';
  end if;
  select * into v_settings from public.site_settings where id;
  if not found then
    return true;
  end if;
  return case p_feature
    when 'signups' then v_settings.signups_enabled
    when 'spotify_uploads' then v_settings.spotify_uploads_enabled
    else v_settings.anniversaries_enabled
  end;
end;
$$;

-- Same as #36, plus 'anniversaries'. Returns whether anything changed (no audit row when not).
create or replace function public.dev_set_feature(p_feature text, p_enabled boolean)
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
  if p_feature not in ('signups', 'spotify_uploads', 'anniversaries') or p_enabled is null then
    raise exception 'unknown_feature' using errcode = '22023';
  end if;
  update public.site_settings
  set signups_enabled = case when p_feature = 'signups' then p_enabled else signups_enabled end,
      spotify_uploads_enabled = case
        when p_feature = 'spotify_uploads' then p_enabled else spotify_uploads_enabled
      end,
      anniversaries_enabled = case
        when p_feature = 'anniversaries' then p_enabled else anniversaries_enabled
      end,
      updated_at = now()
  where id
    and case p_feature
      when 'signups' then signups_enabled
      when 'spotify_uploads' then spotify_uploads_enabled
      else anniversaries_enabled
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
