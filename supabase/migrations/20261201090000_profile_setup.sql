-- #16 Set up my profile: nickname, bio, profile picture and banner.
--
-- Images live in the public Storage bucket `profile-images`, one folder per user:
-- `<user id>/avatar-<ms timestamp>.webp|jpg` and `<user id>/banner-<ms timestamp>.webp|jpg`.
-- The browser crops and re-encodes them before uploading, so the bucket only takes small
-- WebP/JPEG files. Every new image gets a new name (no overwrites), so CDN caches never show
-- an old picture; the app removes the previous file after switching.

-- ---------------------------------------------------------------------------
-- profiles: store Storage paths instead of free URLs
-- ---------------------------------------------------------------------------
-- A path can be checked against the row's own id, so nobody can point their profile at an
-- image outside their own folder (or at another website) through the API. The app builds the
-- public URL from the path. `avatar_url` / `banner_url` were never written and are still read
-- by the released app, so they stay until the next release (drop them in #17).

alter table public.profiles
  add column avatar_path text,
  add column banner_path text,
  add constraint profiles_avatar_path_format
    check (avatar_path ~ ('^' || id::text || '/avatar-[0-9]{1,16}\.(webp|jpg)$')),
  add constraint profiles_banner_path_format
    check (banner_path ~ ('^' || id::text || '/banner-[0-9]{1,16}\.(webp|jpg)$')),
  -- The app trims and turns empty values into null; these keep the API honest too.
  add constraint profiles_nickname_format
    check (nickname ~ '\S' and nickname !~ '[[:cntrl:]]'),
  add constraint profiles_bio_format
    check (bio ~ '\S');

-- ---------------------------------------------------------------------------
-- Storage bucket
-- ---------------------------------------------------------------------------
-- Public: anyone can view the images through their public URL (profiles are public).
-- 2 MB per file: a cropped 1500x500 banner is well below that; the 5 MB limit for the
-- original photo is checked in the browser before cropping.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-images', 'profile-images', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Storage policies: only you can add, see the listing of or remove files in your folder
-- ---------------------------------------------------------------------------
-- No update policy: files are never overwritten. Select is needed for listing and removing
-- (public URLs don't go through RLS, so everyone can still view the images).

create policy "Users can upload their own profile images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Users can list their own profile images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'profile-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Users can delete their own profile images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
