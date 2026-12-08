-- Fix: signing up with an email that's already used.
--
-- Supabase's sign-up hides who is registered: an email of a verified account gets a fake success
-- (we already caught that, #15), and an email of an account that's still waiting for verification
-- "succeeds" too, sends that account's link again and creates nothing: the new username was lost
-- without a word. Ryan's choice: both cases say "That email is already taken".
--
-- `email_registered(email)` answers whether any account uses the address (also as a pending email
-- change). Only the service role may call it (the sign-up action, with the secret key), so it
-- can't be used through the public API to test addresses in bulk.
--
-- New function only: safe for the code on `main`.

create function public.email_registered(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where lower(u.email) = lower(btrim(p_email))
      or lower(nullif(u.email_change, '')) = lower(btrim(p_email))
  );
$$;

comment on function public.email_registered(text) is
  'Whether any account uses this email (verified, waiting for verification, or as a pending email change). Service role only.';

revoke all on function public.email_registered(text) from public;
grant execute on function public.email_registered(text) to service_role;
