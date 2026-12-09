-- Dev panel content tools (#35): quiz questions, the discography and the listener titles are
-- managed from the panel by the owner and devs (Ryan, 2026-12-08: owner + dev only).
--
-- Source of truth (Ryan): the database leads. The seed scripts (`quiz:seed`, `db:seed`) still fill
-- an empty or new database from the JSON files, but they leave alone every row the panel touched:
-- those rows get `panel_edited_at`. Listener titles move from code into `listener_title_tiers`.
--
-- Every write goes through a SECURITY DEFINER function that checks the role with
-- `staff_assert('{owner,dev}')`, checks the input with the same rules as the seed scripts and
-- writes the change and its audit row (`dev_log`) in one transaction. Audit rows of content have no
-- target user; `details` names the item (`question_id`, `album_id`, `song_id`, `levels`).
--
-- Safe for the code on `main`: new columns with defaults, a new table filled with the values that
-- are hard-coded on `main` today, new functions, and a new body for `listener_title_minutes` that
-- gives the same answers as long as the titles aren't edited.

-- Shared helpers ---------------------------------------------------------------------------------

-- Trims and collapses whitespace (incl. newlines) to single spaces; null stays null.
create function public.normalize_content_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(btrim(p_text), '\s+', ' ', 'g');
$$;

revoke all on function public.normalize_content_text(text) from public;

-- Raises 23514 with `p_name` as the message unless `p_text` is 1..p_max characters without
-- control characters. Expects normalized text.
create function public.content_text_check(p_text text, p_max integer, p_name text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text is null or char_length(p_text) not between 1 and p_max or p_text ~ '[[:cntrl:]]' then
    raise exception '%', p_name using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.content_text_check(text, integer, text) from public;

-- {before, after} with only the keys whose values differ; null when nothing differs.
create function public.dev_diff(p_old jsonb, p_new jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when count(*) = 0 then null else jsonb_build_object(
    'before', jsonb_object_agg(n.key, p_old -> n.key),
    'after', jsonb_object_agg(n.key, n.value)
  ) end
  from jsonb_each(p_new) n
  where (p_old -> n.key) is distinct from n.value;
$$;

revoke all on function public.dev_diff(jsonb, jsonb) from public;

-- Quiz questions -------------------------------------------------------------------------------

alter table public.quiz_questions add column panel_edited_at timestamptz;

comment on column public.quiz_questions.panel_edited_at is
  'Last change from the dev panel (#35). Set = the database leads for this row: quiz:seed skips it.';

-- Every question, inactive ones too (RLS shows anon/authenticated only active rows).
create function public.dev_list_quiz_questions()
returns setof public.quiz_questions
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.staff_assert('{owner,dev}');
  return query select q.* from public.quiz_questions q order by q.id;
end;
$$;

revoke all on function public.dev_list_quiz_questions() from public;
grant execute on function public.dev_list_quiz_questions() to authenticated;

-- Checks and normalizes a question like `scripts/quiz/seed.mts` (and src/lib/dev/quiz.ts). Errors:
-- 23514 `invalid_question`, `invalid_answers`, `invalid_explanation`, `invalid_source`;
-- P0001 `answers_not_distinct`, `correct_not_in_answers`, `duplicate_question`.
create function public.quiz_question_values(
  p_id bigint,
  p_question text,
  p_answers text[],
  p_correct text,
  p_explanation text,
  p_source text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_question text := public.normalize_content_text(p_question);
  v_answers text[];
  v_correct text := public.normalize_content_text(p_correct);
  v_explanation text := btrim(regexp_replace(coalesce(p_explanation, ''), '\s+', ' ', 'g'));
  v_source text := btrim(coalesce(p_source, ''));
  v_part text;
begin
  perform public.content_text_check(v_question, 300, 'invalid_question');
  if p_answers is null or cardinality(p_answers) <> 4 then
    raise exception 'invalid_answers' using errcode = '23514';
  end if;
  select array_agg(public.normalize_content_text(a) order by o) into v_answers
  from unnest(p_answers) with ordinality as t(a, o);
  foreach v_part in array v_answers loop
    perform public.content_text_check(v_part, 120, 'invalid_answers');
  end loop;
  if (select count(distinct lower(a)) from unnest(v_answers) a) <> 4 then
    raise exception 'answers_not_distinct' using errcode = 'P0001';
  end if;
  if v_correct is null or not v_correct = any (v_answers) then
    raise exception 'correct_not_in_answers' using errcode = 'P0001';
  end if;
  perform public.content_text_check(nullif(v_explanation, ''), 1000, 'invalid_explanation');
  -- "Title — https://… | Title — https://…": every part needs a title and an http(s) URL.
  if char_length(v_source) not between 1 and 2000 or v_source ~ '[[:cntrl:]]' then
    raise exception 'invalid_source' using errcode = '23514';
  end if;
  foreach v_part in array string_to_array(v_source, ' | ') loop
    if btrim(v_part) !~ '^\S.*?\s+—\s+https?://\S+$' then
      raise exception 'invalid_source' using errcode = '23514';
    end if;
  end loop;
  if exists (
    select 1 from public.quiz_questions q
    where q.id is distinct from p_id
      and lower(public.normalize_content_text(q.question)) = lower(v_question)
  ) then
    raise exception 'duplicate_question' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'question', v_question,
    'answers', to_jsonb(v_answers),
    'correct_answer', v_correct,
    'explanation', v_explanation,
    'source', v_source
  );
end;
$$;

revoke all on function public.quiz_question_values(bigint, text, text[], text, text, text) from public;

-- New question (active). Errors: those of quiz_question_values, 23514 `invalid_slug`,
-- 23505 slug taken. Returns the new id.
create function public.dev_create_quiz_question(
  p_slug text,
  p_category public.quiz_category,
  p_difficulty public.quiz_difficulty,
  p_question text,
  p_answers text[],
  p_correct text,
  p_explanation text,
  p_source text
)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_values jsonb;
  v_id bigint;
begin
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 80 then
    raise exception 'invalid_slug' using errcode = '23514';
  end if;
  if p_category is null or p_difficulty is null then
    raise exception 'invalid_question' using errcode = '23514';
  end if;
  v_values := public.quiz_question_values(null, p_question, p_answers, p_correct, p_explanation,
    p_source);

  insert into public.quiz_questions (
    slug, category, difficulty, question, answers, correct_answer, explanation, source,
    is_active, panel_edited_at
  )
  values (
    v_slug, p_category, p_difficulty, v_values ->> 'question',
    array(select jsonb_array_elements_text(v_values -> 'answers')),
    v_values ->> 'correct_answer', v_values ->> 'explanation', v_values ->> 'source',
    true, now()
  )
  returning id into v_id;

  perform public.dev_log(v_actor, 'quiz_question.create', null, jsonb_build_object(
    'question_id', v_id, 'slug', v_slug, 'after',
    v_values || jsonb_build_object('category', p_category, 'difficulty', p_difficulty)
  ));
  return v_id;
end;
$$;

revoke all on function public.dev_create_quiz_question(
  text, public.quiz_category, public.quiz_difficulty, text, text[], text, text, text
) from public;
grant execute on function public.dev_create_quiz_question(
  text, public.quiz_category, public.quiz_difficulty, text, text[], text, text, text
) to authenticated;

-- Edits every field but the slug (the seed matches on it). Returns whether anything changed.
-- Errors: those of quiz_question_values, P0002 `question_not_found`.
create function public.dev_update_quiz_question(
  p_id bigint,
  p_category public.quiz_category,
  p_difficulty public.quiz_difficulty,
  p_question text,
  p_answers text[],
  p_correct text,
  p_explanation text,
  p_source text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_old public.quiz_questions;
  v_values jsonb;
  v_diff jsonb;
begin
  select * into v_old from public.quiz_questions q where q.id = p_id for update;
  if v_old.id is null then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  if p_category is null or p_difficulty is null then
    raise exception 'invalid_question' using errcode = '23514';
  end if;
  v_values := public.quiz_question_values(p_id, p_question, p_answers, p_correct, p_explanation,
    p_source) || jsonb_build_object('category', p_category, 'difficulty', p_difficulty);
  v_diff := public.dev_diff(jsonb_build_object(
    'question', v_old.question, 'answers', to_jsonb(v_old.answers),
    'correct_answer', v_old.correct_answer, 'explanation', v_old.explanation,
    'source', v_old.source, 'category', v_old.category, 'difficulty', v_old.difficulty
  ), v_values);
  if v_diff is null then
    return false;
  end if;

  update public.quiz_questions q
  set category = p_category,
      difficulty = p_difficulty,
      question = v_values ->> 'question',
      answers = array(select jsonb_array_elements_text(v_values -> 'answers')),
      correct_answer = v_values ->> 'correct_answer',
      explanation = v_values ->> 'explanation',
      source = v_values ->> 'source',
      panel_edited_at = now()
  where q.id = p_id;

  perform public.dev_log(v_actor, 'quiz_question.update', null,
    jsonb_build_object('question_id', p_id, 'slug', v_old.slug) || v_diff);
  return true;
end;
$$;

revoke all on function public.dev_update_quiz_question(
  bigint, public.quiz_category, public.quiz_difficulty, text, text[], text, text, text
) from public;
grant execute on function public.dev_update_quiz_question(
  bigint, public.quiz_category, public.quiz_difficulty, text, text[], text, text, text
) to authenticated;

-- Shows or hides a question in the quiz (answers given to it stay). Returns whether it changed.
-- Errors: P0002 `question_not_found`.
create function public.dev_set_quiz_question_active(p_id bigint, p_active boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_old public.quiz_questions;
begin
  select * into v_old from public.quiz_questions q where q.id = p_id for update;
  if v_old.id is null then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  if v_old.is_active = coalesce(p_active, false) then
    return false;
  end if;
  update public.quiz_questions q
  set is_active = coalesce(p_active, false), panel_edited_at = now()
  where q.id = p_id;
  perform public.dev_log(v_actor,
    case when p_active then 'quiz_question.activate' else 'quiz_question.deactivate' end, null,
    jsonb_build_object('question_id', p_id, 'slug', v_old.slug));
  return true;
end;
$$;

revoke all on function public.dev_set_quiz_question_active(bigint, boolean) from public;
grant execute on function public.dev_set_quiz_question_active(bigint, boolean) to authenticated;

-- Discography ----------------------------------------------------------------------------------

alter table public.albums add column panel_edited_at timestamptz;
alter table public.songs add column panel_edited_at timestamptz;

comment on column public.albums.panel_edited_at is
  'Last change from the dev panel (#35). Set = db:seed leaves this album and its songs alone.';
comment on column public.songs.panel_edited_at is
  'Last change from the dev panel (#35). Set = db:seed leaves this song''s album alone.';

-- Album values like `scripts/discography/seed.mts` (and src/lib/dev/discography.ts). Errors: 23514
-- `invalid_title`, `invalid_album_type`, `invalid_year`, `invalid_cover_url`.
create function public.album_values(
  p_title text,
  p_album_type public.album_type,
  p_release_year integer,
  p_cover_url text
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_title text := public.normalize_content_text(p_title);
  v_cover text := nullif(btrim(coalesce(p_cover_url, '')), '');
begin
  perform public.content_text_check(v_title, 100, 'invalid_title');
  if p_album_type is null then
    raise exception 'invalid_album_type' using errcode = '23514';
  end if;
  if p_release_year is null or p_release_year not between 1999 and 2100 then
    raise exception 'invalid_year' using errcode = '23514';
  end if;
  -- Covers come from Spotify's image CDN, the only image host next.config.ts allows.
  if v_cover is not null and v_cover !~ '^https://i\.scdn\.co/image/[A-Za-z0-9]{1,100}$' then
    raise exception 'invalid_cover_url' using errcode = '23514';
  end if;
  return jsonb_build_object('title', v_title, 'album_type', p_album_type,
    'release_year', p_release_year, 'cover_url', v_cover);
end;
$$;

revoke all on function public.album_values(text, public.album_type, integer, text) from public;

-- Song values. Errors: 23514 `invalid_title`, `invalid_position`, `invalid_duration`,
-- `invalid_year`.
create function public.song_values(
  p_title text,
  p_disc integer,
  p_track integer,
  p_duration_ms integer,
  p_release_year integer
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_title text := public.normalize_content_text(p_title);
begin
  perform public.content_text_check(v_title, 150, 'invalid_title');
  if p_disc is null or p_track is null or p_disc not between 1 and 20
    or p_track not between 1 and 999
  then
    raise exception 'invalid_position' using errcode = '23514';
  end if;
  -- 1 second to 2 hours.
  if p_duration_ms is null or p_duration_ms not between 1000 and 7200000 then
    raise exception 'invalid_duration' using errcode = '23514';
  end if;
  if p_release_year is null or p_release_year not between 1999 and 2100 then
    raise exception 'invalid_year' using errcode = '23514';
  end if;
  return jsonb_build_object('title', v_title, 'disc_number', p_disc, 'track_number', p_track,
    'duration_ms', p_duration_ms, 'release_year', p_release_year);
end;
$$;

revoke all on function public.song_values(text, integer, integer, integer, integer) from public;

-- New release with its songs, e.g. from a Spotify album the server just read (src/lib/dev/spotify.ts).
-- p_album: { slug, title, albumType, releaseYear, coverUrl, spotifyUri }; p_songs: [{ title,
-- discNumber, trackNumber, durationMs, releaseYear, spotifyUri }]. Errors: those of album_values /
-- song_values, 23514 `invalid_slug`, `invalid_spotify_uri`, `no_songs`, P0001 `duplicate_position`,
-- 23505 slug or Spotify URI already in the discography. Returns the new album id.
create function public.dev_create_release(p_album jsonb, p_songs jsonb)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_slug text := lower(btrim(coalesce(p_album ->> 'slug', '')));
  v_uri text := nullif(btrim(coalesce(p_album ->> 'spotifyUri', '')), '');
  v_album jsonb;
  v_song jsonb;
  v_values jsonb;
  v_song_uri text;
  v_id bigint;
  v_positions text[] := '{}';
  v_count integer := 0;
begin
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 80 then
    raise exception 'invalid_slug' using errcode = '23514';
  end if;
  if v_uri is not null and v_uri !~ '^spotify:album:[A-Za-z0-9]{22}$' then
    raise exception 'invalid_spotify_uri' using errcode = '23514';
  end if;
  begin
    v_album := public.album_values(p_album ->> 'title',
      (p_album ->> 'albumType')::public.album_type,
      (p_album ->> 'releaseYear')::integer, p_album ->> 'coverUrl');
  exception when invalid_text_representation then
    raise exception 'invalid_album_type' using errcode = '23514';
  end;
  if jsonb_typeof(p_songs) is distinct from 'array' or jsonb_array_length(p_songs) = 0
    or jsonb_array_length(p_songs) > 100
  then
    raise exception 'no_songs' using errcode = '23514';
  end if;

  insert into public.albums (slug, title, album_type, release_year, cover_url, spotify_uri,
    panel_edited_at)
  values (v_slug, v_album ->> 'title', (v_album ->> 'album_type')::public.album_type,
    (v_album ->> 'release_year')::smallint, v_album ->> 'cover_url', v_uri, now())
  returning id into v_id;

  for v_song in select * from jsonb_array_elements(p_songs) loop
    v_values := public.song_values(v_song ->> 'title', (v_song ->> 'discNumber')::integer,
      (v_song ->> 'trackNumber')::integer, (v_song ->> 'durationMs')::integer,
      (v_song ->> 'releaseYear')::integer);
    v_song_uri := nullif(btrim(coalesce(v_song ->> 'spotifyUri', '')), '');
    if v_song_uri is not null and v_song_uri !~ '^spotify:track:[A-Za-z0-9]{22}$' then
      raise exception 'invalid_spotify_uri' using errcode = '23514';
    end if;
    if (v_values ->> 'disc_number') || '-' || (v_values ->> 'track_number') = any (v_positions) then
      raise exception 'duplicate_position' using errcode = 'P0001';
    end if;
    v_positions := v_positions || ((v_values ->> 'disc_number') || '-' || (v_values ->> 'track_number'));
    insert into public.songs (album_id, title, disc_number, track_number, duration_ms, spotify_uri,
      release_year, panel_edited_at)
    values (v_id, v_values ->> 'title', (v_values ->> 'disc_number')::smallint,
      (v_values ->> 'track_number')::smallint, (v_values ->> 'duration_ms')::integer, v_song_uri,
      (v_values ->> 'release_year')::smallint, now());
    v_count := v_count + 1;
  end loop;

  perform public.dev_log(v_actor, 'album.create', null, jsonb_build_object(
    'album_id', v_id, 'slug', v_slug, 'spotify_uri', v_uri, 'songs', v_count, 'after', v_album
  ));
  return v_id;
exception when numeric_value_out_of_range or invalid_text_representation then
  raise exception 'invalid_position' using errcode = '23514';
end;
$$;

revoke all on function public.dev_create_release(jsonb, jsonb) from public;
grant execute on function public.dev_create_release(jsonb, jsonb) to authenticated;

-- Edits title, type, year and cover (slug and Spotify URI stay: filters and plays use them).
-- Returns whether anything changed. Errors: those of album_values, P0002 `album_not_found`.
create function public.dev_update_album(
  p_id bigint,
  p_title text,
  p_album_type public.album_type,
  p_release_year integer,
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
  v_diff := public.dev_diff(jsonb_build_object('title', v_old.title,
    'album_type', v_old.album_type, 'release_year', v_old.release_year,
    'cover_url', v_old.cover_url), v_values);
  if v_diff is null then
    return false;
  end if;
  update public.albums a
  set title = v_values ->> 'title',
      album_type = p_album_type,
      release_year = p_release_year,
      cover_url = v_values ->> 'cover_url',
      panel_edited_at = now()
  where a.id = p_id;
  perform public.dev_log(v_actor, 'album.update', null,
    jsonb_build_object('album_id', p_id, 'slug', v_old.slug) || v_diff);
  return true;
end;
$$;

revoke all on function public.dev_update_album(bigint, text, public.album_type, integer, text)
  from public;
grant execute on function public.dev_update_album(bigint, text, public.album_type, integer, text)
  to authenticated;

-- Edits a song's title, position, length and year (its id and Spotify URI stay, so plays keep
-- pointing at it). Returns whether anything changed. Errors: those of song_values, P0002
-- `song_not_found`, 23505 another song of the album already has that disc/track.
create function public.dev_update_song(
  p_id bigint,
  p_title text,
  p_disc integer,
  p_track integer,
  p_duration_ms integer,
  p_release_year integer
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
  v_diff jsonb;
begin
  select * into v_old from public.songs s where s.id = p_id for update;
  if v_old.id is null then
    raise exception 'song_not_found' using errcode = 'P0002';
  end if;
  v_values := public.song_values(p_title, p_disc, p_track, p_duration_ms, p_release_year);
  v_diff := public.dev_diff(jsonb_build_object('title', v_old.title,
    'disc_number', v_old.disc_number, 'track_number', v_old.track_number,
    'duration_ms', v_old.duration_ms, 'release_year', v_old.release_year), v_values);
  if v_diff is null then
    return false;
  end if;
  update public.songs s
  set title = v_values ->> 'title',
      disc_number = p_disc,
      track_number = p_track,
      duration_ms = p_duration_ms,
      release_year = p_release_year,
      panel_edited_at = now()
  where s.id = p_id;
  perform public.dev_log(v_actor, 'song.update', null,
    jsonb_build_object('song_id', p_id, 'album_id', v_old.album_id) || v_diff);
  return true;
end;
$$;

revoke all on function public.dev_update_song(bigint, text, integer, integer, integer, integer)
  from public;
grant execute on function public.dev_update_song(bigint, text, integer, integer, integer, integer)
  to authenticated;

-- Listener titles ------------------------------------------------------------------------------

create table public.listener_title_tiers (
  level smallint primary key check (level between 1 and 8),
  -- Same rules as special title texts (#34): trimmed, single spaces, 1-32 characters.
  name text not null check (
    char_length(name) between 1 and 32
    and name = btrim(name)
    and name !~ '\s\s'
    and name !~ '[[:cntrl:]]'
  ),
  -- Minimum minutes per range (src/lib/stats/listening-stats.ts ListeningRange). The panel function
  -- keeps them rising from tier to tier.
  min_month integer not null check (min_month between 1 and 1000000),
  min_half_year integer not null check (min_half_year between 1 and 1000000),
  min_year integer not null check (min_year between 1 and 1000000),
  min_lifetime integer not null check (min_lifetime between 1 and 1000000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create unique index listener_title_tiers_name_key on public.listener_title_tiers (lower(name));

comment on table public.listener_title_tiers is
  'The 8 listener titles (#26) with their minimum minutes per range; edited in the dev panel (#35). Public read; written only by dev_update_listener_titles.';

-- The values hard-coded in src/lib/stats/listener-title.ts until #35.
insert into public.listener_title_tiers (level, name, min_month, min_half_year, min_year, min_lifetime)
values
  (1, 'Bat Country Tourist', 5, 15, 30, 60),
  (2, 'Unholy Confessor', 15, 75, 150, 300),
  (3, 'Sidewinder', 45, 250, 500, 1000),
  (4, 'City of Evil Resident', 120, 750, 1500, 3000),
  (5, 'Nightmare Survivor', 300, 1750, 3500, 7500),
  (6, 'Shepherd of Fire', 600, 3500, 7000, 15000),
  (7, 'Deathbat Devotee', 1000, 6000, 12000, 30000),
  (8, 'Hail to the King', 1800, 10000, 20000, 60000);

alter table public.listener_title_tiers enable row level security;

create policy "Listener titles are public"
  on public.listener_title_tiers for select
  to anon, authenticated
  using (true);

grant select on public.listener_title_tiers to anon, authenticated;
grant all on public.listener_title_tiers to service_role;

-- Saves all 8 tiers at once (so the order rule can be checked across them).
-- p_tiers: [{ level, name, month, halfYear, year, lifetime }] for levels 1-8. Errors: 23514
-- `invalid_tiers`, `invalid_tier_name` (+ the level in DETAIL), `invalid_minutes`;
-- P0001 `duplicate_tier_name`, `minutes_not_rising` (DETAIL = range). Returns whether anything
-- changed; renaming a tier also renames special titles without their own text (#34).
create function public.dev_update_listener_titles(p_tiers jsonb)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.staff_assert('{owner,dev}');
  v_new jsonb := '[]'::jsonb;
  v_tier jsonb;
  v_name text;
  v_level integer;
  v_range text;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
  v_old jsonb;
  v_row jsonb;
begin
  if jsonb_typeof(p_tiers) is distinct from 'array' or jsonb_array_length(p_tiers) <> 8 then
    raise exception 'invalid_tiers' using errcode = '23514';
  end if;
  begin
    for v_tier in select t from jsonb_array_elements(p_tiers) t order by (t ->> 'level')::integer
    loop
      v_level := (v_tier ->> 'level')::integer;
      v_name := public.normalize_content_text(v_tier ->> 'name');
      if v_name is null or char_length(v_name) not between 1 and 32 or v_name ~ '[[:cntrl:]]' then
        raise exception 'invalid_tier_name' using errcode = '23514', detail = v_level::text;
      end if;
      v_new := v_new || jsonb_build_array(jsonb_build_object(
        'level', v_level, 'name', v_name,
        'min_month', (v_tier ->> 'month')::integer,
        'min_half_year', (v_tier ->> 'halfYear')::integer,
        'min_year', (v_tier ->> 'year')::integer,
        'min_lifetime', (v_tier ->> 'lifetime')::integer
      ));
    end loop;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'invalid_minutes' using errcode = '23514';
  end;

  if (select array_agg((t ->> 'level')::integer order by (t ->> 'level')::integer)
      from jsonb_array_elements(v_new) t) is distinct from array[1, 2, 3, 4, 5, 6, 7, 8]
  then
    raise exception 'invalid_tiers' using errcode = '23514';
  end if;
  if (select count(distinct lower(t ->> 'name')) from jsonb_array_elements(v_new) t) <> 8 then
    raise exception 'duplicate_tier_name' using errcode = 'P0001';
  end if;
  foreach v_range in array array['min_month', 'min_half_year', 'min_year', 'min_lifetime'] loop
    if exists (
      select 1 from jsonb_array_elements(v_new) t
      where (t ->> v_range) is null or (t ->> v_range)::integer not between 1 and 1000000
    ) then
      raise exception 'invalid_minutes' using errcode = '23514', detail = v_range;
    end if;
    if exists (
      select 1
      from jsonb_array_elements(v_new) a
      join jsonb_array_elements(v_new) b on (b ->> 'level')::integer = (a ->> 'level')::integer + 1
      where (b ->> v_range)::integer <= (a ->> v_range)::integer
    ) then
      raise exception 'minutes_not_rising' using errcode = 'P0001', detail = v_range;
    end if;
  end loop;

  -- Lock all rows, then compare per tier.
  perform 1 from public.listener_title_tiers for update;
  for v_row in select t from jsonb_array_elements(v_new) t loop
    select jsonb_build_object('level', l.level, 'name', l.name, 'min_month', l.min_month,
      'min_half_year', l.min_half_year, 'min_year', l.min_year, 'min_lifetime', l.min_lifetime)
    into v_old
    from public.listener_title_tiers l where l.level = (v_row ->> 'level')::integer;
    if v_old is distinct from v_row then
      v_before := v_before || jsonb_build_object(v_row ->> 'level', v_old);
      v_after := v_after || jsonb_build_object(v_row ->> 'level', v_row);
    end if;
  end loop;
  if v_after = '{}'::jsonb then
    return false;
  end if;

  -- Names are unique per row: park the changed ones first so two tiers can swap names.
  update public.listener_title_tiers l
  set name = '~' || l.level
  where l.level::text in (select jsonb_object_keys(v_after));
  update public.listener_title_tiers l
  set name = n.v ->> 'name',
      min_month = (n.v ->> 'min_month')::integer,
      min_half_year = (n.v ->> 'min_half_year')::integer,
      min_year = (n.v ->> 'min_year')::integer,
      min_lifetime = (n.v ->> 'min_lifetime')::integer,
      updated_by = v_actor,
      updated_at = now()
  from (select value as v from jsonb_each(v_after)) n
  where l.level = (n.v ->> 'level')::integer;

  perform public.dev_log(v_actor, 'listener_titles.update', null, jsonb_build_object(
    'levels', (select jsonb_agg(k::integer order by k::integer) from jsonb_object_keys(v_after) k),
    'before', v_before, 'after', v_after
  ));
  return true;
end;
$$;

revoke all on function public.dev_update_listener_titles(jsonb) from public;
grant execute on function public.dev_update_listener_titles(jsonb) to authenticated;

-- listener_title_minutes (#32) now reads the lifetime thresholds from the table.
create or replace function public.listener_title_minutes(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  -- Lifetime minutes rounded like the app's `msToMinutes` (Math.round of ms / 60,000).
  with total as (
    select round(coalesce(sum(lp.ms_played), 0) / 60000.0)::integer as minutes
    from public.listening_plays lp
    where lp.user_id = p_user_id
  )
  select case
    when (select public.can_view_stats(p_user_id, 'listening')) then t.minutes
    else coalesce(
      (
        select max(l.min_lifetime)
        from public.listener_title_tiers l
        where l.min_lifetime <= t.minutes
      ),
      0
    )
  end
  from total t
  where p_user_id is not null;
$$;
