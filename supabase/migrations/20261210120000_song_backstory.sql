-- #45 Song cards fly out with backstory.
--
-- 1. `songs.slug`: a fixed, readable id per song for share links (`/songs?song=<slug>`). Set once
--    (backfilled here, new songs by trigger) and never changed by the panel, so a shared link
--    keeps working when a song is renamed. Like album slugs (#35).
-- 2. `songs.backstory`: optional text written by Ryan in `/dev/discography/<id>`, shown when a
--    song is opened. Plain text, max 2000 characters; a blank line starts a new paragraph.
--    No AI-generated text (#39).
-- 3. `dev_update_song` takes the backstory too (audit `song.update`, same as the other fields).

-- Slugs ----------------------------------------------------------------------------------------

-- "Bat Country" -> "bat-country". Lowercase letters/digits joined by single hyphens, at most
-- 60 characters; "song" when nothing is left (e.g. a title with only symbols).
create function public.song_slug_base(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(btrim(left(btrim(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', '-', 'g'), '-'), 60), '-'), ''),
    'song'
  );
$$;

revoke all on function public.song_slug_base(text) from public;

-- A free slug for a song: its title, else title + album, else title + album + id.
create function public.song_slug_for(p_title text, p_album_id bigint, p_id bigint)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_slug text := public.song_slug_base(p_title);
begin
  if not exists (select 1 from public.songs s where s.slug = v_slug) then
    return v_slug;
  end if;
  v_slug := v_slug || '-' || public.song_slug_base(
    (select a.slug from public.albums a where a.id = p_album_id));
  if not exists (select 1 from public.songs s where s.slug = v_slug) then
    return v_slug;
  end if;
  return v_slug || '-' || p_id;
end;
$$;

revoke all on function public.song_slug_for(text, bigint, bigint) from public;

alter table public.songs add column slug text;

-- Oldest releases first, so the first song with a title gets the plain slug.
do $$
declare
  r record;
begin
  for r in
    select s.id, s.title, s.album_id
    from public.songs s
    join public.albums a on a.id = s.album_id
    order by a.release_year, a.id, s.disc_number, s.track_number
  loop
    update public.songs s set slug = public.song_slug_for(r.title, r.album_id, r.id)
    where s.id = r.id;
  end loop;
end;
$$;

alter table public.songs
  alter column slug set not null,
  add constraint songs_slug_key unique (slug),
  add constraint songs_slug_check check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 140);

-- New songs (db:seed, dev panel releases) get a slug unless one is given. Security definer so
-- the seed (service role) can use the revoked helpers above.
create function public.songs_set_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is null then
    new.slug := public.song_slug_for(new.title, new.album_id, new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.songs_set_slug() from public;

create trigger songs_set_slug
  before insert on public.songs
  for each row execute function public.songs_set_slug();

-- Backstory ------------------------------------------------------------------------------------

alter table public.songs
  add column backstory text,
  add constraint songs_backstory_check check (
    backstory is null or char_length(backstory) between 1 and 2000
  );

-- Cleans a backstory: line endings to \n, every paragraph (split on blank lines) trimmed with
-- inner whitespace collapsed to single spaces, empty paragraphs dropped, joined by one blank
-- line. Empty -> null (no backstory). Same rules as normalizeBackstory() in src/lib/songs-text.ts.
create function public.normalize_backstory(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(array_to_string(array(
    select public.normalize_content_text(t.part)
    from regexp_split_to_table(replace(coalesce(p_text, ''), chr(13), ''), '\n\s*\n')
      with ordinality as t(part, n)
    where btrim(t.part, E' \t\n') <> ''
    order by t.n
  ), E'\n\n'), '');
$$;

revoke all on function public.normalize_backstory(text) from public;

-- Edit song: now with backstory --------------------------------------------------------------

drop function public.dev_update_song(bigint, text, integer, integer, integer, integer);

-- Edits a song's title, position, length, year and backstory (its id, slug and Spotify URI
-- stay, so plays and shared links keep pointing at it). p_backstory null or blank = none.
-- Returns whether anything changed. Errors: those of song_values, 23514 `invalid_backstory`,
-- P0002 `song_not_found`, 23505 another song of the album already has that disc/track.
create function public.dev_update_song(
  p_id bigint,
  p_title text,
  p_disc integer,
  p_track integer,
  p_duration_ms integer,
  p_release_year integer,
  p_backstory text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_old public.songs;
  v_values jsonb;
  v_backstory text := public.normalize_backstory(p_backstory);
  v_diff jsonb;
begin
  select * into v_old from public.songs s where s.id = p_id for update;
  if v_old.id is null then
    raise exception 'song_not_found' using errcode = 'P0002';
  end if;
  v_values := public.song_values(p_title, p_disc, p_track, p_duration_ms, p_release_year);
  if v_backstory is not null and (char_length(v_backstory) > 2000
    or replace(v_backstory, E'\n', '') ~ '[[:cntrl:]]')
  then
    raise exception 'invalid_backstory' using errcode = '23514';
  end if;
  v_values := v_values || jsonb_build_object('backstory', v_backstory);
  v_diff := public.dev_diff(jsonb_build_object('title', v_old.title,
    'disc_number', v_old.disc_number, 'track_number', v_old.track_number,
    'duration_ms', v_old.duration_ms, 'release_year', v_old.release_year,
    'backstory', v_old.backstory), v_values);
  if v_diff is null then
    return false;
  end if;
  update public.songs s
  set title = v_values ->> 'title',
      disc_number = p_disc,
      track_number = p_track,
      duration_ms = p_duration_ms,
      release_year = p_release_year,
      backstory = v_backstory,
      panel_edited_at = now()
  where s.id = p_id;
  perform public.dev_log(v_actor, 'song.update', null,
    jsonb_build_object('song_id', p_id, 'album_id', v_old.album_id) || v_diff);
  return true;
end;
$$;

revoke all on function public.dev_update_song(bigint, text, integer, integer, integer, integer, text)
  from public;
grant execute on function public.dev_update_song(bigint, text, integer, integer, integer, integer, text)
  to authenticated;
