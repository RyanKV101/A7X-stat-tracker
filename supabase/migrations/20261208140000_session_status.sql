-- Fix after #34: "Log out everywhere" and suspending take effect right away.
--
-- The app checks the login token locally (getClaims), so a token that was already handed out kept
-- working for up to an hour after its session was deleted or the user was banned. The proxy now
-- asks `session_status()` on every request from a logged-in user and logs them out when it says
-- `ended` or `suspended`.
--
-- Returns jsonb:
--   {"status": "anonymous"}                       no user in the token
--   {"status": "active"}                          session exists, not banned
--   {"status": "ended"}                           session deleted (log out everywhere) or user gone
--   {"status": "suspended", "until", "reason"}    banned right now; until null = until lifted
-- Only ever about the caller (auth.uid()), so a user can read their own suspension reason and
-- nobody else's.
--
-- New function only: safe for the code on `main` (it doesn't call it).

create function public.session_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session text := (select auth.jwt() ->> 'session_id');
  v_user auth.users;
  v_suspension public.account_suspensions;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'anonymous');
  end if;

  select * into v_user from auth.users u where u.id = v_uid;
  if v_user.id is null then
    return jsonb_build_object('status', 'ended');
  end if;

  if v_user.banned_until > now() then
    select * into v_suspension from public.account_suspensions s where s.user_id = v_uid;
    return jsonb_build_object(
      'status', 'suspended',
      -- From the panel (#34): its own end date (null = until lifted). Banned another way (e.g. the
      -- Supabase dashboard): banned_until, unless it's the 100-year "until lifted" ban.
      'until', case
        when v_suspension.user_id is not null then v_suspension.until
        when v_user.banned_until < now() + interval '50 years' then v_user.banned_until
      end,
      'reason', v_suspension.reason
    );
  end if;

  if v_session ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and not exists (
      select 1 from auth.sessions s where s.id = v_session::uuid and s.user_id = v_uid
    )
  then
    return jsonb_build_object('status', 'ended');
  end if;

  return jsonb_build_object('status', 'active');
end;
$$;

comment on function public.session_status() is
  'Whether the caller''s session is still valid (fix after #34): active / ended / suspended (with until + reason) / anonymous. The proxy logs out ended and suspended sessions.';

revoke all on function public.session_status() from public;
grant execute on function public.session_status() to anon, authenticated;
