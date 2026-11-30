-- #15 Create an account: every new auth user gets a profile row straight away.
--
-- The sign-up form sends the chosen username as user metadata (`options.data.username`).
-- The app checks the format and availability first; the constraints on `profiles.username`
-- (format check + case-insensitive unique) are the real guard. When the insert fails
-- (e.g. someone took the name a moment earlier) the whole sign-up fails, so there is never
-- an auth user without a profile. Users created without a username (dashboard, invites)
-- get a placeholder `fan_<12 hex>` they can change later (#17).
--
-- SECURITY DEFINER because it runs as part of GoTrue's insert into `auth.users`, where the
-- caller has no rights on `public.profiles`.

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested text := nullif(btrim(new.raw_user_meta_data ->> 'username'), '');
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(requested, 'fan_' || left(replace(new.id::text, '-', ''), 12)));
  return new;
end;
$$;

-- Only the trigger may run it.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: any user created before this migration (e.g. a test user from the dashboard).
insert into public.profiles (id, username)
select u.id, 'fan_' || left(replace(u.id::text, '-', ''), 12)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
