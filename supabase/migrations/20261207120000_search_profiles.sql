-- #31 Search for users.
--
-- `/fans` searches profiles by username and nickname while you type. Profiles are already public
-- read (#3), so this adds no new access: it only makes the search fast and ranked, which a plain
-- PostgREST `ilike` filter can't do.
--
-- Matching is case-insensitive and on any part of the name; a leading "@" is ignored and
-- whitespace is collapsed. Ranking (lower = better):
--   0 username is exactly the query
--   1 nickname is exactly the query
--   2 username starts with the query
--   3 nickname (or one of its words) starts with the query
--   4 the query appears somewhere else in the username or nickname
-- Ties: shorter username first, then alphabetical, then id (stable pages).
--
-- Sign-ups that never verified their email are left out: they hold a username (#15 known gap,
-- cleanup planned in #34) but aren't real fans yet. That needs `auth.users`, so the function is
-- SECURITY DEFINER; it only returns public profile columns.

create extension if not exists pg_trgm with schema extensions;

-- Trigram indexes so "contains" searches don't scan every profile. They match the exact
-- expressions used in the function below (`lower(<column>::text)`).
create index profiles_username_trgm_idx
  on public.profiles using gin (lower(username::text) extensions.gin_trgm_ops);
create index profiles_nickname_trgm_idx
  on public.profiles using gin (lower(nickname) extensions.gin_trgm_ops);

create function public.search_profiles(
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
      -- Trim, drop a leading "@", collapse whitespace, lowercase.
      lower(regexp_replace(regexp_replace(btrim(coalesce(p_query, '')), '^@+', ''), '\s+', ' ', 'g')) as q
  ),
  query as (
    select
      q,
      -- Escape LIKE wildcards so "%" and "_" are matched literally ("fan_" is a common prefix).
      replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from input
    -- Shorter than 2 characters (or longer than 50): no results.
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

comment on function public.search_profiles(text, integer, integer) is
  'Verified fans whose username or nickname contains p_query (case-insensitive, leading @ ignored, 2-50 characters), best matches first. total_matches = number of matches before limit/offset (#31).';

revoke execute on function public.search_profiles(text, integer, integer) from public;
grant execute on function public.search_profiles(text, integer, integer)
  to anon, authenticated, service_role;
