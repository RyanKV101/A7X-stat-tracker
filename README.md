# A7X Stat Tracker

Fan site for Avenged Sevenfold: browse every song, play the quiz, track your listening stats and follow other fans.

## Stack

- [Next.js](https://nextjs.org) (App Router, TypeScript)
- [Tailwind CSS](https://tailwindcss.com)
- [Supabase](https://supabase.com) (auth, Postgres, storage)
- Spotify Extended Streaming History upload + [ListenBrainz](https://listenbrainz.org) for listening data

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command                       | What it does                                                               |
| ----------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                 | Start the dev server                                                       |
| `npm run build`               | Production build                                                           |
| `npm run start`               | Run the production build                                                   |
| `npm run lint`                | ESLint                                                                     |
| `npm run typecheck`           | TypeScript check                                                           |
| `npm run format`              | Format all files with Prettier                                             |
| `npm run format:check`        | Check formatting                                                           |
| `npm run db:start`            | Start the local Supabase stack (needs Docker)                              |
| `npm run db:stop`             | Stop the local Supabase stack                                              |
| `npm run db:reset`            | Rebuild the local DB from migrations and seed                              |
| `npm run db:migration <name>` | Create a new migration file                                                |
| `npm run db:push`             | Apply migrations to the linked Supabase project                            |
| `npm run db:types`            | Regenerate `src/types/database.types.ts` from the linked project           |
| `npm run discography:fetch`   | Fetch albums and tracks from Spotify into `supabase/seed/discography.json` |
| `npm run db:seed`             | Load `discography.json` into the albums and songs tables                   |
| `npm run quiz:seed`           | Load `quiz-questions.json` into the quiz_questions table                   |

## Supabase

The hosted project runs in an EU region (West EU, Ireland). The Supabase CLI is installed as a dev dependency, so use it through `npx supabase`.

One-time setup:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>   # asks for the database password
```

Workflow for schema changes:

1. `npm run db:migration <name>` and write the SQL in `supabase/migrations/`
2. `npm run db:reset` to test it locally (optional, needs Docker)
3. `npm run db:push` to apply it to the hosted project
4. `npm run db:types` to update the TypeScript types

Clients live in `src/lib/supabase/`:

- `client.ts`: for Client Components
- `server.ts`: for Server Components, Server Actions and Route Handlers
- `admin.ts`: secret-key client that bypasses RLS and can use the Auth admin API (#18, only for deleting accounts); server only, after checking who the user is
- `proxy.ts`: refreshes the auth session on every request (wired up in `src/proxy.ts`)

## Accounts

Sign-up, login, logout and password reset (#15) use Supabase Auth with email + password. Changing your email or password and deleting your account live in account settings, `/settings/security` (#18, moved from `/account` in #37; see "Profile and account settings").

| Route                | What it does                                                                                                                                                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/signup`            | username, email, password (twice) -> "check your email" screen with a resend button; an email that already belongs to an account (verified or still waiting for verification, checked with `email_registered()` and the secret key, also on blur) gets "That email is already taken" with log in / reset links |
| `/login`             | email + password, `?next=/path` to go back afterwards (only paths on this site); right credentials of an unverified account show the verification screen with a resend button (Supabase only says "not confirmed" after the password checks out, so that screen needs the account's own credentials)           |
| `/forgot-password`   | sends a reset link (never says whether an account exists)                                                                                                                                                                                                                                                      |
| `/reset-password`    | sets a new password; needs the session the reset link creates                                                                                                                                                                                                                                                  |
| `/auth/confirm`      | where email links land: verifies the token and logs you in                                                                                                                                                                                                                                                     |
| `/auth/link-expired` | where expired, used or broken verification links go; shown even when someone is logged in (the login page would send them on to their profile)                                                                                                                                                                 |
| `/settings/security` | account settings: change email, change password, delete account (#18; was `/account`, which redirects here since #37)                                                                                                                                                                                          |
| `/account/deleted`   | shown after deleting your account                                                                                                                                                                                                                                                                              |

- **Logic:** server actions in `src/app/auth/actions.ts`; rules shared by forms and actions in `src/lib/auth/validation.ts` (username `^[A-Za-z0-9_]{3,20}$`, password 8-72 characters with a letter and a number); Supabase errors become readable messages in `src/lib/auth/errors.ts`. Forms live in `src/components/auth/` (`useActionState`); they check fields on blur (incl. whether the username is free), keep the typed values after a failed submit (never passwords) and move focus to the first error. The server actions repeat every check.
- **Profiles:** the trigger `on_auth_user_created` (migration `20261130170000_signup_profile.sql`) creates the `profiles` row from the username in the sign-up metadata. A taken or invalid username makes the whole sign-up fail, so there's never a user without a profile. Usernames are unique regardless of case.
- **Email links:** our templates (`supabase/templates/`) link to `{{ .RedirectTo }}?token_hash=...&type=...`, and the app passes `<site URL>/auth/confirm` as the redirect, so links work on localhost, previews and production, in any browser. If the redirect URL isn't allowed, Supabase falls back to the Site URL; `src/proxy.ts` forwards `/?token_hash=` and `/?code=` to `/auth/confirm`. Expired or used links go back to `/login` or `/forgot-password` with a message.
- **Logout:** in the account menu (desktop header), the mobile menu and (#37) the account settings sidebar.
- **After verifying:** the email link logs you in and opens `/profile/edit?welcome=1` (#16, was `/profile/setup`).
- **Account settings (#18):** server actions in `src/app/account/actions.ts`, forms in `src/components/account/`, linked from the account menu, the mobile menu and `/profile` ("Account settings"). Every change needs your current password, checked by `verifyPassword()` (`src/lib/auth/verify-password.ts`): it signs in on a separate client without cookies and ends that extra session right away, so your own session isn't touched.
  - **Email:** `updateUser({ email })` sends a confirmation link (template `supabase/templates/email_change.html`). With "Secure email change" on, the current address gets one too and both must be clicked; until then you keep logging in with the old address and Settings > Security shows the pending change. `/auth/confirm` sends you to `/settings/security?email=confirm-other` after the first link and `/settings/security?email=changed` once it's done (old `/account?email=` links redirect there with the query). An address that's already in use gives an error.
  - **Password:** current password + new password twice (same rules as sign-up). Afterwards your other devices are logged out (`signOut({ scope: "others" })`).
  - **Delete account:** under the "Danger Line" (#37) on Settings > Security; a confirmation dialog where you retype your username and current password. Then the action removes everything in `profile-images/<user id>/` (Storage files don't cascade; if that fails nothing is deleted) and deletes the auth user with the admin API (`src/lib/supabase/admin.ts`, needs `SUPABASE_SECRET_KEY` on the server). All tables cascade from `auth.users` -> `profiles`: quiz attempts, plays, imports, the ListenBrainz connection and follows. The session cookies are cleared and you land on `/account/deleted`.

### Supabase dashboard setup (hosted project)

1. **Authentication -> URL Configuration:** Site URL = the production URL. Redirect URLs: `http://localhost:3000/**`, `http://127.0.0.1:3000/**`, `https://*-<vercel-scope>.vercel.app/**` and `<production URL>/**`.
2. **Authentication -> Sign In / Providers -> Email:** "Confirm email" on, minimum password length 8, password requirements "letters and digits".
3. **Authentication -> Emails -> Templates:** paste `supabase/templates/confirmation.html` into "Confirm signup", `supabase/templates/recovery.html` into "Reset password" and `supabase/templates/email_change.html` into "Change email address" (#18), with the subjects from `supabase/config.toml`. Keep "Secure email change" on (Sign In / Providers -> Email) and "Secure password change" off: the app already asks for the current password, and that setting would block password changes in sessions older than 24 hours.
4. **Authentication -> Emails -> SMTP Settings:** Supabase's built-in mailer only delivers to members of the Supabase organization and a few emails per hour. Set up a custom SMTP provider (e.g. Resend) before real users sign up.

## Profile

`/profile` (#17) is the logged-in user's own profile: banner, picture, nickname, @username, follower counts (#29), listener title (placeholder until #26), bio, quiz stats (#14) and listening stats (placeholder linking to `/stats` until #24). Profile data comes from `getMyProfile()` (`src/lib/profile/profile.ts`); a failed query shows an error instead of sending you to the login page. Until you've added anything, a "Make your profile yours" card links to the edit page. Since #37 the title row has only two buttons, "Profile settings" and "Account settings".

`/profile/edit` (#16 as `/profile/setup`, which now redirects there with its query string, via `next.config.ts`) edits the profile picture, banner, nickname, bio and username (who can see your stats moved to Settings > Privacy in #37). Each part saves on its own; every save calls `revalidatePath("/", "layout")`, so the profile and the header show the change right away. New users land there after verifying their email (`?welcome=1`, with "Skip for now").

- **Username (#17):** `updateUsername` + on-blur `checkNewUsername` in `src/app/profile/actions.ts`. Same rules as sign-up (`validateUsername`), availability via `usernameAvailability()` (`src/lib/auth/username.ts`, shared with sign-up) with your own row left out, so changing only the casing is allowed. The case-insensitive unique index has the final say (a race gives "taken").

- **Images:** picked in the browser (JPG, PNG or WebP, max 5 MB; at least 200 × 200 for the picture, 600 × 200 for the banner), cropped with `react-easy-crop` in a modal (picture 1:1 shown as a circle, banner 3:1; drag, zoom slider/scroll/pinch, arrow keys) and re-encoded on a canvas to WebP (JPEG where WebP encoding isn't supported): picture max 512 × 512, banner max 1500 × 500, never upscaled. Logic in `src/lib/profile/images.ts` (rules, paths) and `src/lib/profile/crop.ts` (browser-only).
- **Storage:** public bucket `profile-images` (migration `20261201090000_profile_setup.sql`, max 2 MB, WebP/JPEG only). Files go to `<user id>/avatar-<timestamp>.webp` / `banner-...`; Storage RLS only lets you upload, list and delete in your own folder. Every upload gets a new name (cached for a year, no stale CDN copies); the old file is removed after switching.
- **Database:** `profiles.avatar_path` / `banner_path` store the Storage path, not a URL; a check constraint only accepts paths in the row's own folder, so nobody can point their profile at another site. `profileImageUrl()` in `src/lib/profile/profile.ts` builds the public URL. (The old `avatar_url` / `banner_url` columns are unused and get dropped after this is released.)
- **Flow:** the browser uploads straight to Storage, then the `saveProfileImage` server action (`src/app/profile/actions.ts`) checks the path and that the file exists, updates the profile and removes the previous file. `removeProfileImage` clears it. Nickname (max 40) and bio (max 300) are saved by `updateProfileDetails`; both are trimmed and empty means none (rules in `src/lib/profile/validation.ts`, also enforced by DB checks).

## Profile and account settings

Since #37 the profile area has two entry points, "Profile settings" and "Account settings", on `/profile`, in the account menu and in the mobile menu. Routes and labels live in `src/lib/settings.ts` (pure).

- **Profile settings** (`src/app/profile/(settings)/`, a route group with a shared layout): `PageHeader` + two buttons above the banner (`ProfileSettingsNav`, links with `aria-current`): "Edit profile" (`/profile/edit`, the editor; where "Profile settings" opens) and "Public profile preview" (`/profile/preview`). The preview renders your `/u/<username>` page through `PublicProfilePreview` (`src/components/social/public-profile.tsx`) as another fan sees it: "As a fan" (default) or "As a follower" (`?as=followers`). The database always shows you your own stats, so the preview decides with `visibleToOthers()` (`src/lib/profile/stats-visibility.ts`, same rule as `can_view_stats`). No Follow button or "this is you" note there. The listening range tabs keep `?as=` when they rewrite the URL.
- **Account settings** (`src/app/settings/`): layout with `PageHeader` and a sidebar (`SettingsNav`, `src/components/settings/settings-nav.tsx`): Security, Privacy, Listening data, one page each, plus Log out under the list. The sidebar is plain links with `aria-current="page"` (navigation, so no ARIA tabs); below `md` it becomes a row of underlined tabs that scrolls sideways, and Log out stays in the mobile menu. Pages: `/settings/security` (email, password and the "Danger Line" with Delete account, plus the `?email=` notices), `/settings/privacy` (#32's form), `/settings/listening-data` (since #41 where your listening data comes from: "Your ListenBrainz" or the guide to connect it, "Your Spotify data" with the upload (`ListeningDataSources` in `src/components/stats/listening-data-sources.tsx`), then deleting your listening data). Each page checks the session inside its own `<Suspense>` (logged out -> login with `?next=` back, error -> message, never a redirect). The forms and server actions are unchanged (`src/components/account/`, `src/app/account/actions.ts`).
- **Old links:** `next.config.ts` redirects `/account` and `/settings` to `/settings/security` (not permanent, query kept). Hashes never reach the server but browsers keep them across the redirect, so `LegacyHashRedirect` (on Security and the profile editor) forwards `#listening-data` and `#privacy` to their new pages; other hashes (e.g. `#account-delete-heading`) stay. The unlocked `/stats` does the same for the sections that moved to Settings > Listening data in #41 (`#listenbrainz`, `#listenbrainz-guide`, `#spotify-data`, `#spotify-upload`, `MOVED_STATS_HASHES` in `src/lib/settings.ts`); the locked page still has those sections itself. `/account/deleted` is unchanged.

## Following fans

`/u/<username>` (#29) is a fan's public profile: banner, picture, name, @username, bio, follower counts and a Follow button; since #30 also their lifetime listener title, quiz stats and listening stats (see "Public profile stats" below). Usernames match regardless of case and redirect to the real casing; unknown or invalid names are a 404. Your own `/u/<username>` shows "Edit profile" instead of Follow, and `/profile` links to it ("Public profile").

- **Data:** the `follows` table from the initial migration (public read; only the follower can insert or delete their own row; following yourself is blocked by a check). No migration in #29. Loaders in `src/lib/social/follows.ts`: `getFollowCounts`, `getFollowState` (do I follow them, do they follow me), `getFollowList` (30 per page, newest first, `profiles!follows_<side>_id_fkey` embed), `getFollowedIds` (buttons in a list). `getProfileByUsername` lives in `src/lib/profile/profile.ts`.
- **Follow / unfollow:** server action `setFollow(profileId, follow)` in `src/app/u/actions.ts`. The follower is always the logged-in user; following twice or unfollowing someone you don't follow just ends in the asked state. `FollowButton` (`src/components/social/follow-button.tsx`) flips at once and goes back with a message on an error; an expired session goes to `/login?next=<this page>`.
- **Counts and lists:** `FollowCounts` ("12 followers · 3 following") in the profile header on `/profile` and `/u/<username>`, linking to `/u/<username>/followers` and `/u/<username>/following` (public, also logged out; `?page=`). Logged-in visitors get a Follow / Following button per fan; a fan who follows you shows a "Follows you" badge on their profile.
- **Header nav:** on routes with a dynamic param `usePathname()` suspends while prerendering (`cacheComponents`), so the desktop nav links sit in `<Suspense>` with `NavLinksFallback` (same links, nothing marked current).

## Finding fans

`/fans` (#31, "Fans" in the main nav) searches fans by username or nickname, also logged out.

- **Searching:** results update while you type (300 ms after the last keystroke, Enter searches right away) by replacing `?q=` in the URL, so a search can be shared and renders on the server. The previous results stay (dimmed) until the new ones are in. At least 2 characters; a leading `@` and extra spaces are ignored. The box is `FanSearchBox` (`src/components/social/fan-search-box.tsx`, client), the results `FanResults` (`fan-results.tsx`, server), query rules in `src/lib/social/search-query.ts` (pure, shared with the browser) and the loader `searchFans()` in `src/lib/social/search.ts`.
- **Results:** at most 20 (when there are more: "Showing the top 20 of n fans. Keep typing to narrow it down."). Each row has picture, name, @username and, for logged-in visitors, a Follow / Following button ("You" on your own row). The row is `FanRow` (`fan-row.tsx`), also used by the follower lists. Logged-out visitors get a log-in link that comes back to the same search. An empty "Following" list on your own profile links to `/fans`.
- **Database (migration `20261207120000_search_profiles.sql`):** `search_profiles(p_query, p_limit = 20, p_offset = 0)` matches case-insensitively anywhere in the username or nickname (LIKE wildcards escaped, so `fan_` matches literally) and ranks exact username, exact nickname, username starts with, nickname (word) starts with, then the rest; ties go to the shorter username. `total_matches` is the count before the limit. Sign-ups that never verified their email are left out, which needs `auth.users`, so the function is `SECURITY DEFINER` (it only returns public profile columns). `pg_trgm` GIN indexes on `lower(username)` and `lower(nickname)` keep "contains" searches fast. Executable by `anon`, `authenticated` and `service_role`.

## Dev panel

A hidden panel for the team at `/dev` (#33: role, shell, profile tags, audit log; #34: roles, user lookup and account tools; #35: quiz, discography and listener titles; #36: dashboard, audit log viewer and site switches; #38: adding and removing listener titles; #48: achievements, see Hidden achievements).

- **Roles (#34):** stored in the database, table `dev_users` with a `role` (`staff_role` enum: `owner`, `dev`, `head_mod`, `mod`) and `granted_by` (migrations `20261207180000_dev_panel.sql` + `20261208090000_dev_user_tools.sql`; RLS on, no policies or grants for `anon`/`authenticated`). The account with username `DevBat` is the owner (there is one). What each role can do:
  - **owner:** everything, and the only one who gives or takes away the dev, head mod and mod roles;
  - **dev:** everything except managing the team: account details and actions, bans, deletes, listening data, unverified sign-ups;
  - **head mod:** moderate profiles, tags and special titles; add and remove mods;
  - **mod:** moderate profiles, tags and special titles.
    Mods and head mods can't moderate team members; only the owner acts on the owner. Nobody can change their own role, and the owner role can't be given or removed from the panel (SQL only). `staff_role()` returns the caller's role, `is_dev()` is true for the owner and devs. Pure rules for the UI in `src/lib/dev/roles.ts`; the database checks everything again (`staff_assert(roles)`, `dev_check_target`).
- **Hidden for everyone else:** the proxy (`src/proxy.ts` -> `updateSession(request, { panel })` in `src/lib/supabase/proxy.ts`) calls `staff_role()` for `/dev` and everything under it and rewrites everyone without a role to a path that doesn't exist, so they get the normal 404 page with a real 404 status; `/dev/dashboard`, `/dev/audit`, `/dev/site`, `/dev/unverified`, `/dev/quiz`, `/dev/discography`, `/dev/titles` and `/dev/achievements` also turn mods and head mods away (`panelAccess` in `src/lib/dev/paths.ts`). The layout checks again (`requireStaff()` / `requireDev()` in `src/lib/dev/access.ts`). The account menu and mobile menu show "Dev panel" (owner, dev) or "Mod panel" (mods) from `getCurrentUser().staffRole`. Server action POSTs skip the proxy check; the actions and the database check the role themselves.
- **Sidebar:** the sections are a sidebar list on the left (`DevNav`, `src/components/dev/dev-nav.tsx`), same pattern as account settings: plain links with `aria-current`, a gold bar on the current one, and below `md` a row of tabs that scrolls sideways with the current tab scrolled into view. The layout only passes the sections the role may open (mods: Users and Team).
- **Pages:** `/dev` finds any user by username or nickname (`dev_search_profiles`: unverified and suspended users included, with role and tag count). `/dev/profiles/<id>` is the user page: Account (owner + dev: email, verified, sign-up date, last login, active sessions, suspension; resend verification, free username, log out everywhere, suspend / lift, delete account), Profile (username, nickname, bio; remove picture or banner), Special listener title, Tags (#33) and Listening data (owner + dev: plays per source, Spotify upload history, ListenBrainz sync state with Sync now / Reset stuck sync / Clear sync error, delete or redo plays per source). `/dev/unverified` (owner + dev) lists sign-ups that never confirmed their email, with "Free username" (it becomes the `fan_<12 hex>` placeholder) and "Resend email". `/dev/team` shows the team; the owner and head mods search anyone by username or nickname as they type (`dev_search_profiles`, same as "Find a user"), pick them, and get role cards with the roles they may give plus "No role" (current one preselected, Save; "No role" asks to confirm and removes the role). Clicking a team member opens the same cards. Yourself, the owner, roles out of reach (a head mod picking a dev), unverified and suspended users show why instead of the cards (`teamRoleBlock` in `src/lib/dev/roles.ts`); one server action `saveTeamRole` calls `dev_grant_role` or `dev_revoke_role`. Destructive actions ask to confirm (delete account: retype the username); success messages show in one live region at the bottom of the panel (`DevNoticeProvider`), errors next to the form.
- **Suspensions:** `dev_suspend_user` sets Supabase Auth's `auth.users.banned_until` (1 / 7 / 30 days, or 100 years for "until lifted"), ends every session (`auth.sessions`) and stores the reason in `account_suspensions` (dev-only). While suspended, the user can't log in, the profiles select policy hides their profile from everyone but themselves and the team (`profile_is_hidden()`), so `/u/<username>` is the not-found page and follower lists skip them, and the fan search leaves them out. A timed ban ends by itself.
- **Session check:** the login token is checked locally, so on its own an ended session ("Log out everywhere") or a ban would only bite when the token expires (up to an hour). The proxy therefore calls `session_status()` (migration `20261208140000_session_status.sql`) on every request from a logged-in user: `ended` -> logged out on the spot; `suspended` -> logged out and sent to `/suspended`, which shows the end date and the team's reason (passed in a 10-minute httpOnly cookie, `src/lib/auth/session-status.ts`). If the check fails (database unreachable, function not pushed yet) nothing happens. The header (account menu) sits in the root layout, which Next keeps on in-app navigation, so the logout always happens on a full page load: an in-app request with a dead session gets a non-page answer (409), which makes Next load the page fully; a server action runs logged out and sets an `a7x_reload` cookie so the next navigation reloads. Next strips its own `rsc` / prefetch headers before the proxy, so it tells requests apart with `sec-fetch-dest` and `next-action`. The login form only says "This account is suspended": Supabase checks the ban before the password, so the reason would leak to anyone who knows the email.
- **Special listener titles:** `profile_title_overrides` (public read): a tier for the emblem and, optionally, custom text (1-32 characters). Since #38 the tier is stored by id (`tier_id`, set with `dev_set_special_title`), so adding or removing other tiers never moves it to a different tier; `tier` is a copy of that tier's level kept by a trigger (read by older code and used as a fallback). `ProfileListenerTitle` shows it instead of the earned lifetime title on `/profile` and `/u/<username>`; `/stats` still shows the earned titles per range.
- **Profile tags (#33):** free text, trimmed with single spaces, 1-24 characters, no control characters, unique per profile ignoring case, in one of 5 theme styles; at most 6 per profile; editor `ProfileTagsEditor`, rules in `src/lib/dev/profile-tags.ts`. Shown in the profile header next to the listener title. Since #34 every staff role can edit them.
- **Writes and the audit log:** nothing in the panel writes tables directly. Every change goes through a `dev_*` function (`SECURITY DEFINER`, executable by `authenticated`) that checks the role, makes the change and writes a `dev_audit_log` row (actor, action like `profile.update`, `account.suspend`, `staff_role.grant`, target user, details) in the same transaction; changes that change nothing aren't logged. Actions that need the Supabase admin API or ListenBrainz run that part in the server action with the secret key after the database checked the role, and log through `dev_log_action` (`account.resend_verification`, `listenbrainz.sync`, `account.delete_failed`); an account delete is logged by `dev_prepare_account_delete` before the delete. Server actions: `src/app/dev/actions.ts` (tags), `user-actions.ts` (user page), `team-actions.ts`. `dev_audit_log` is readable by the owner and devs (viewer at `/dev/audit` since #36).
- **Content (#35, owner + dev):** migration `20261208180000_dev_content.sql`. The database leads: rows changed or added in the panel get `panel_edited_at`, and the seed scripts leave them alone (see Discography data / Quiz question bank). Every change clears the public cache of that content (`updateTag("quiz-questions" | "songs" | "listener-titles")` in `src/app/dev/content-actions.ts`), so the site shows it without a deploy. Audit actions: `quiz_question.create/update/activate/deactivate`, `album.create/update`, `song.update`, `listener_titles.update` (no target user; `details` has `question_id` / `album_id` / `song_id` / `levels` and before/after of the changed fields).
  - `/dev/quiz`: the bank with search and filters (inactive questions too, via `dev_list_quiz_questions`); `/dev/quiz/new` and `/dev/quiz/<id>`: category, difficulty, question, 4 answers with the right one marked, explanation, 1-5 sources (stored as `Title — URL | …`). Same checks as `quiz:seed` (`src/lib/dev/quiz.ts`, again in `quiz_question_values`). The slug is suggested from the question and fixed once saved. "Take out of the quiz" sets `is_active = false` (answers keep counting). Generated questions (#12) follow the discography and aren't listed.
  - `/dev/discography`: every release, and "Add a release": paste a Spotify album link, the server reads it (`src/lib/dev/spotify.ts`, client credentials) and shows title, type, year, cover and tracks (live versions, other artists and songs already in the discography start unticked; "- Remastered" suffixes dropped like the fetch script); on "Add release" the server reads Spotify again and `dev_create_release` adds the album + picked songs. Needs `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` on the server (see Environment variables). `/dev/discography/<id>`: title, type, year, release date (#47, optional, must fall in the release year; see Dates that matter) and cover link (Spotify image links only) of a release, and per song title, disc/track, length, year and backstory (#45, see Songs page). Slugs and Spotify links can't be changed (filter links and plays depend on them); song ids never change.
  - `/dev/titles`: the listener title ladder, saved together with `dev_save_listener_titles` (#38, migration `20261209150000_listener_title_ladder.sql`; replaced `dev_update_listener_titles`). 3 to 15 tiers, lowest first, each with a name (unique), an emblem colour (8 to pick from) and minimum minutes per range (rising from tier to tier in every range). "Add a tier" sits between every two tiers and at both ends; a new tier gets minutes halfway between its neighbours where there's room and the emblem of the tier below. "Remove" takes a tier out of the form (listed under "Removed when you save" with "Put back"); saving with removed tiers asks first and shows where their special titles go: the nearest kept tier below (by the old order), else the nearest one above, else (every old tier removed) the new tier at the same position. The database does the same, logs `listener_titles.update` with `tiers`, `added`, `removed` (with moved special titles), `special_titles_moved` and before/after per tier, and returns how many special titles moved. Tiers have a stable `id` (the #26 tiers are 1-8); `level` is their position. Rules in `src/lib/dev/listener-titles.ts` (`newTierDraft`, `readTierDrafts`, `removedTiers`).
- **Dashboard, audit log and site switches (#36, owner + dev):** migration `20261209090000_dev_dashboard.sql`.
  - `/dev/dashboard` (`dev_dashboard()`): users (verified, suspended, new this week), sign-ups per day for 30 days (Amsterdam days), Spotify uploads, plays per source, ListenBrainz connections and their errors, the last ListenBrainz cron run, and recent problems (failed or unfinished cron runs of the last 14 days, connections with a sync error, failed account deletes of the last 30 days). Cron runs are recorded in `cron_runs` by the cron route (`src/lib/cron-runs.ts`: `running` -> `ok` / `partial` / `error`; a run still `running` after 15 minutes shows as "didn't finish").
  - `/dev/audit` (`dev_audit_log_page`, `dev_audit_log_filters`): every audit row with usernames, newest first, 50 per page ("Older entries" = `?before=<id>`). Filter by who did it, an action or a group (`?action=account.`) and the user it was done to (`?user=<username>`, also finds deleted accounts by the username kept in `details`).
  - `/dev/site`: feature switches and the announcement banner in `site_settings` (one row, public read). **Sign-ups** off: `/signup` says sign-ups are closed and the `signUp` action refuses; a trigger on `auth.users` (`block_closed_signups`) also stops sign-ups made straight against the API, but lets users without a username through (Supabase dashboard, invites). **Spotify uploads** off: `/stats` (while locked) and Settings > Listening data show a notice instead of the upload and the insert policies of `plays` / `listening_imports` refuse Spotify file rows (the ListenBrainz sync uses the service role and keeps working). **Banner:** up to 200 characters, shown under the header on every page (`AnnouncementBanner` in the root layout); the text is kept when it's hidden. **Anniversaries** (#47) off: no 28 December tribute and no album anniversary lines, normal embers; the card lists the studio albums and EPs that still have no release date. Changes go through `dev_set_feature` / `dev_update_announcement` (audit actions `feature.enable` / `feature.disable` with `details.feature`, `announcement.update` with before/after) and clear the cached settings (`updateTag("site-settings")`), so they take effect on the next request without a deploy. `loadSiteSettings()` (`src/lib/site-settings.ts`) falls back to "everything on, no banner" when the row can't be read.
- **Managing the team by SQL** (e.g. a new owner): `update public.dev_users set role = 'dev' where role = 'owner'; insert into public.dev_users (user_id, role) select id, 'owner' from public.profiles where username = '<name>' on conflict (user_id) do update set role = 'owner';`

## Discography data

Albums and songs come from the Spotify Web API and are stored in `supabase/seed/discography.json`, which is committed, so seeding doesn't need Spotify access.

- **What's included** is set in `scripts/discography/releases.json`: the 8 studio albums, the EPs (Warmness on the Soul if it's on Spotify, Black Reign, STATICA), Diamonds in the Rough (B-sides) and the standalone single Magic. The studio bonus tracks of The Stage deluxe edition (Dose + covers) are stored as disc 2 of The Stage. Live albums and live tracks are left out. Release years are the original ones, not Spotify's reissue dates.
- **Fetch** (`npm run discography:fetch`) needs `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` from an app on the [Spotify dashboard](https://developer.spotify.com/dashboard) (client credentials, no user login). The artist's release list from Spotify (capped at 30 releases in dev mode) misses the newest ones (Magic, STATICA), so those have `spotifyId` set. It pins the chosen edition of every release in the JSON, so later runs pick the same one; use `-- --refresh` to resolve them again. At the end it lists Spotify releases that aren't in `releases.json`, so non-album singles can be added there.
- **Seed** (`npm run db:seed`) uses the service role key. Albums upsert on `slug`; songs are matched on Spotify URI (or position + title), so re-running never creates duplicates and song ids (and the plays pointing at them) stay the same. `-- --dry-run` shows what would change, `-- --prune` deletes songs that are no longer in the JSON.
- **Since #35 the database leads:** new releases are added and fixes are made in the dev panel (`/dev/discography`). An album changed or added there, or with a song changed there (`panel_edited_at`), is skipped completely by `db:seed` ("kept from the dev panel"); the JSON only fills a new database. Releases added in the panel aren't in the JSON.

## Quiz question bank

The hand-checked quiz questions live in `supabase/seed/quiz-questions.json` (220 questions). Every question has:

- a `slug` (lowercase kebab-case, prefixed with its category), used as the stable key
- a `category` (`songs`, `albums`, `members`, `history`, `fun_facts`) and a `difficulty` (`easy`, `medium`, `hard`)
- 4 `answers`, of which `correctAnswer` is one, plus a short `explanation`
- a `source` note with the page(s) the fact was checked against (`Title — URL`, several joined with `|`)

Facts come from sources that were checked by hand (mostly Wikipedia, plus Loudwire, Louder and Blabbermouth for recent news); nothing is AI-generated. Questions that can be generated from the songs and albums tables ("Which album is <song> on?") are generated on the fly instead (see below).

- **Seed** (`npm run quiz:seed`) uses the service role key and validates the JSON first (4 distinct answers, correct answer among them, known category/difficulty, unique slugs and questions, a URL in every source). Questions upsert on `slug`, so rewording a question keeps its id and the attempts pointing at it. Questions removed from the JSON are set to `is_active = false` (hidden from the quiz); `-- --prune` deletes them instead, `-- --dry-run` only shows what would change.
- **Adding a question:** since #35 in the dev panel (`/dev/quiz/new`); the database leads. `quiz:seed` never updates, deactivates or deletes a question changed or added in the panel (`panel_edited_at`); it only fills in what's missing. The JSON is no longer updated with panel changes.

## Generated quiz questions

So the quiz never runs out, extra questions are generated on the fly from the songs and albums data in `src/lib/quiz/generated-questions.ts`. Nothing is stored: generated questions have no `quiz_questions` row (`quiz_attempts.question_id` stays null for them). The module is pure, so it runs on the server and in the browser; feed it the result of `getSongs()`.

| Template             | Example                                        | Category | Difficulty | Wrong answers                        |
| -------------------- | ---------------------------------------------- | -------- | ---------- | ------------------------------------ |
| `album-of-song`      | Which album is “Bat Country” on?               | songs    | easy       | other releases                       |
| `song-on-album`      | Which of these songs is on City of Evil?       | albums   | easy       | one song from each of 3 other albums |
| `album-release-year` | In which year was Nightmare released?          | albums   | medium     | release years of other records       |
| `opening-track`      | Which song opens Hail to the King?             | albums   | medium     | other songs from that album          |
| `not-on-album`       | Which of these songs is NOT on The Stage?      | albums   | medium     | 3 songs that are on that album       |
| `track-number`       | Which track number is “Burn It Down” on …?     | songs    | hard       | other track numbers on that album    |
| `longest-song`       | Which is the longest song on Hail to the King? | albums   | hard       | other songs from that album          |

- **API:** `generateQuestions(songs, count, { difficulty, exclude, random })`, `generateQuestion(songs, options)` (null when the pool is used up) and `countGeneratedQuestions(songs, difficulty?)`. Each question has a stable `key` (`gen-<template>-<subject>`); pass the keys already asked as `exclude` to avoid repeats in a session. Answers come shuffled; `random` can be seeded for tests.
- **Mixed:** a template is picked first, then a subject, so templates with a question per song don't crowd out the ones with a question per album.
- **Guards:** songs whose title is on more than one release and title tracks ("Nightmare" on Nightmare) are left out of the which-album/which-song templates; track numbers only for single-disc releases; longest song only when it's at least a second longer than the runner-up; every question has 4 distinct answers.
- **Pool** with the current discography (121 songs, 12 releases): 1,519 questions (easy 228, medium 1,160, hard 131).

## Quiz page

`/quiz` (#13) mixes the question bank with generated questions. `Quiz` (`src/components/quiz/quiz.tsx`, server) loads `getQuizBank()` (`src/lib/quiz/bank.ts`, active `quiz_questions`, cached like `getSongs()` with tag `quiz-questions`), `getSongs()` and the current user inside `<Suspense>`, then renders `QuizGame` (client), which does everything else in the browser.

- **Difficulty:** easy, medium, hard or mixed (every difficulty). The picker shows how many questions each has.
- **Picking:** `nextQuestion()` in `src/lib/quiz/deck.ts` (pure) takes a bank question half of the time (`BANK_SHARE`) while both pools have questions left, otherwise a generated one. Bank answers are shuffled on display.
- **No repeats:** asked keys (`bank-<slug>` / `gen-...`) are kept in `sessionStorage` (`a7x-quiz-asked`), so a refresh doesn't bring them back. When a difficulty runs out, the player can pick another one or start over (clears the list).
- **After answering:** right/wrong, the correct answer, the explanation and (for bank questions) the source links, then "Next question". Score, streak and best streak for this visit are shown above the question.
- **Saving:** logged-in users get a `quiz_attempts` row per answer via the `saveQuizAnswer` server action (`src/app/quiz/actions.ts`). The browser only sends the chosen answer; the server decides `correct` and `difficulty` itself. Bank questions are checked against their `quiz_questions` row; generated questions (no row, `question_id` null) are rebuilt from their key with `findGeneratedAnswer()` and the cached song data. Guests play without saving.

## Public profile stats

Since #30 `/u/<username>` shows a fan's stats (`PublicProfile` in `src/components/social/public-profile.tsx`); since #32 only to the people their privacy settings allow (see "Stats privacy" below). On your own `/u/<username>` you always see all your stats, with a note on who else can.

- **What shows:** the lifetime listener title in the header (links down to the listening stats, `#listening`), the quiz stats card (`QuizStatsSection` with `ownerName`: no "Play the quiz" prompts) and the full listening stats from `/stats` with the same range tabs, title card, top lists and fun facts (`PublicListeningStats` in `src/components/social/public-listening-stats.tsx` -> `ListeningStats` with `ownerName`). No "data up to" notice or upload nudges; without plays it says the fan hasn't added listening data yet. Shared components take an optional `ownerName` and then talk about "them" instead of "you"; without it nothing changes on `/stats` or `/profile`. `loadAllListeningStats()` (`src/lib/stats/load-listening-stats.ts`) loads every range + fun facts for both pages.
- **Database (migration `20261207090000_public_profile_stats.sql`):** only the totals are public, not the rows behind them. `plays`, `listening_imports` and `quiz_attempts` keep their owner-only RLS; `quiz_stats`, `listening_song_totals` and `listening_fun_facts` became `SECURITY DEFINER` and only return numbers when `can_view_stats(p_user_id, 'listening' | 'quiz')` says the caller may see them (hidden = zeros / no rows). Since #32 it follows the owner's privacy settings. All four are executable by `anon`, `authenticated` and `service_role`.

## Stats privacy

Every fan chooses who can see their listening stats and their quiz stats (#32), each on its own: everyone (default), followers only (fans who follow them) or only them. The listener title, name, pictures, bio and follower counts stay public either way.

- **Setting:** Settings > Privacy, `/settings/privacy` (#37; was the `#privacy` section of `/profile/edit`, old links are forwarded; `ProfilePrivacyForm` in `src/components/profile/profile-privacy-form.tsx`): a radio group per kind, saved together by the server action `updateStatsVisibility` (`src/app/profile/actions.ts`, anything but the three values is rejected, revalidates the layout so profiles change at once). Values, labels and helpers in `src/lib/profile/stats-visibility.ts` (pure); `MyProfile.statsVisibility` carries both settings.
- **Database (migration `20261207150000_stats_visibility.sql`):** enum `stats_visibility` (`everyone` / `followers` / `only_me`) and the columns `profiles.listening_visibility` + `quiz_visibility` (default `everyone`; public read like the rest of `profiles`, only the owner can update). `can_view_stats(p_user_id, kind)` returns true for your own stats, otherwise by the owner's setting (`followers` = the caller has a `follows` row for them; logged out only sees `everyone`). The stats functions from #30 already ask it, so hidden stats come back as zeros / no rows, also when someone calls the API directly. The service role has no `auth.uid()`, so it gets the logged-out answer.
- **Public profile:** `StatsGate` asks `can_view_stats` once per kind (`getStatsViewAccess` in `src/lib/social/stats-access.ts`) and shows `HiddenStats` (`src/components/social/hidden-stats.tsx`) instead of the section: "For followers only" (logged out: "Log in to follow" button back to the profile) or "Private". If that check fails the normal section renders; the data stays protected by the functions themselves. Following someone revalidates the page, so their stats appear right away.
- **Listener title:** stays visible when listening stats are hidden. On public profiles it comes from `listener_title_minutes(p_user_id)` (`loadListenerTitleMinutes`): exact lifetime minutes for visitors who may see the listening stats, otherwise only the minimum of the tier reached (or 0), so it gives the title but not the minutes. Since #35 it reads the lifetime thresholds from `listener_title_tiers`.

## Quiz stats

Every logged-in player's all-time quiz stats (#14) are shown on `/profile` (`QuizStatsSection` in `src/components/quiz/quiz-stats.tsx`, inside `<Suspense>`): answered, accuracy overall and per difficulty, best streak and current streak.

- **Database:** `public.quiz_stats(p_user_id)` (migration `20261130150000_quiz_stats.sql`) aggregates `quiz_attempts` in one query and always returns one row. Streaks follow answer order (`answered_at`, then `id`): best = longest run of correct answers, current = correct answers since the last wrong one.
- **Access:** since #30 `SECURITY DEFINER`, gated by `can_view_stats(p_user_id, 'quiz')` (see "Public profile stats"); the raw `quiz_attempts` rows stay owner-only. Executable by `anon`, `authenticated` and `service_role`.
- **App:** `getQuizStats(userId)` in `src/lib/quiz/stats.ts` calls it via `supabase.rpc` and returns null on failure (the card then shows an error message instead of zeros); `accuracy()` rounds to whole percentages.

## Stats page

`/stats` stays locked until the user has at least one play (`getStatsAccess()` in `src/lib/stats/access.ts`, rendered by `StatsGate` in `src/components/stats/` inside `<Suspense>`):

- **Logged out:** how unlocking works, with log-in / sign-up links (`?next=/stats`).
- **Locked:** the two options (Spotify Extended Streaming History upload, ListenBrainz), a step-by-step guide to request the Spotify export (up to 30 days) and how to link Spotify to ListenBrainz, ending in the token form (#22).
- **Waiting for your Spotify export:** after "I've requested my export" the request date is stored in `spotify_export_requests` (owner-only table, one row per user, migration `20261201150000_stats_unlock.sql`), so the waiting state shows on every device: requested date, "expected by" (+30 days), a calendar reminder (`.ics`, built by `src/lib/stats/export-request.ts`), "I requested it again" and "Stop waiting". After 30 days it nudges to check spam or request again. Dates are shown in Europe/Amsterdam.
- **Unlocked:** only the stats (#24, #25) and, at the bottom, "Manage listening data" to Settings > Listening data (#41). "Your ListenBrainz" (or a card to connect it, #22) and "Your Spotify data" (#21: "data up to" and "last uploaded" from the newest `listening_imports` row, how to request a new export, and the upload for a newer export) live there now, with the same section ids; shared pieces in `src/components/stats/data-source-parts.tsx`. Data changes revalidate both pages (`revalidateListeningPages()` in `src/lib/stats/revalidate.ts`).

### Spotify upload

Logged-in users without data get an upload card (`SpotifyUpload` in `src/components/stats/spotify-upload.tsx`) below the two options; the waiting card's "Upload my export" and the Spotify option's "Upload my file" jump to it.

- **Input:** the ZIP Spotify sends (`my_spotify_data.zip`) or the loose `Streaming_History_Audio_*.json` files (older exports: `endsong_*.json`), picked or dropped. Video history files are ignored; the regular one-year "Account data" (`StreamingHistory_music_*.json`) gets an explanation that we need the extended history.
- **In the browser:** `readSpotifyExport()` (`src/lib/stats/read-export.ts`) opens the ZIP with a small built-in reader (`src/lib/stats/zip.ts`: central directory + `DecompressionStream("deflate-raw")`, ZIP64 aware, reads entries straight from the `File`, no dependency) and feeds every row to `HistoryCollector` (`src/lib/stats/spotify-history.ts`). Only Avenged Sevenfold rows (album artist) that match one of our songs are kept, as `{ songId, playedAt, msPlayed, skipped }`; IP address, country, platform/device and all other listening never leave the browser.
- **Matching:** Spotify track URI first, then the title (case/accent/punctuation-insensitive), then the title without same-recording suffixes ("- 2014 Remaster", "(Radio Edit)", "Deluxe"...). Suffixes like Live, Demo, Acoustic, Alternate or Remix never match, and plays from live albums only match songs whose own album is part of the release name (the B-sides on "Live in the LBC & Diamonds in the Rough" still count). Unmatched A7X plays are not stored; the summary lists them per track.
- **What's stored:** every matched play, also very short ones (stats decide later what counts). `played_at` = Spotify's `ts` (UTC, when the play ended); `skipped` = Spotify's value or null. The export end date = the latest `ts` in the files (any artist).
- **Saving:** server actions in `src/app/stats/actions.ts`: `importSpotifyPlays` (batches of 1,000, every value re-checked with `validateImportPlay`, `insert ... on conflict do nothing` on the `plays` unique key, so retries and re-uploads never count a play twice; returns how many were new) and `finishSpotifyImport` (one `listening_imports` row with the end date + new plays, clears the waiting state from #19). No migration needed. The summary shows new plays, plays that were already there, "data up to" and the untracked plays; "See my stats" refreshes the page into its unlocked state.

### Newer Spotify exports

Once there is data, Settings > Listening data (on `/stats` until #41) has an upload card (`SpotifyUpload` with `variant="update"`) under "Your Spotify data" (`src/components/stats/spotify-data.tsx`), so users can upload a newer export whenever they like (#21). Without data the same page offers the first upload; its "See my stats" opens `/stats`.

- **No double counting:** Spotify always sends the full history, so a new export repeats every play we already have. `importSpotifyPlays` skips those on the `plays` unique key (user, source, song, `played_at`); only new plays are added and counted.
- **Data up to:** every finished upload adds its own `listening_imports` row; "data up to" is the latest `export_end_date` of all of them (`getStatsAccess().spotifyImport`), so uploading an older file never moves it back. `exportEndChange()` in `src/lib/stats/spotify-history.ts` decides the sentence in the summary (first / newer / not newer).
- **No new A7X plays:** on the unlocked page a newer export without new Avenged Sevenfold plays is still recorded (0 new plays), so "data up to" moves forward. On the locked page a file without matched plays still shows "No Avenged Sevenfold plays we could match" and saves nothing.
- **Summary:** new plays, plays already there, how "data up to" changed, untracked plays, and "Upload another file". The page refreshes right after the upload so the "Your Spotify data" card shows the new date while the summary stays on screen.

### ListenBrainz

Users can connect [ListenBrainz](https://listenbrainz.org) next to (or instead of) the Spotify file (#22). The first version used Last.fm, but since 1 December 2026 every Last.fm API key needs a paid Last.fm Pro subscription, so it was swapped for ListenBrainz (free, open source, can record Spotify listening itself). Code in `src/lib/listenbrainz/`, UI in `src/components/stats/listenbrainz-*.tsx`.

- **Connecting:** the user pastes their ListenBrainz user token (listenbrainz.org/settings). The `connectListenBrainz` action checks it with `GET /1/validate-token` (gives the account name) and stores it with the secret-key client. The token proves the account is theirs and is needed for the export API. Connecting the same account again (e.g. with a reset token) keeps the synced plays; another account replaces them. No app key is needed.
- **API etiquette:** every call sends `User-Agent: A7X-Stat-Tracker/1.0 ( <site URL> )` (ListenBrainz requires a contact), calls are spaced ~1 s apart, 429 answers become "try again later". ListenBrainz's bot protection now and then answers with an HTML page instead of JSON; that call is retried once.
- **Sync:** `syncListenBrainzStep()` (`src/lib/listenbrainz/sync.ts`) runs one step and saves its state in `listenbrainz_connections`, so it can stop anywhere and continue later.
  - First import up to 10,000 listens: the listens endpoint (`max_ts`, 1,000 per call) walking back from now.
  - First import above 10,000: ListenBrainz asks apps to use its export API instead. We request (or reuse) a full export, check back until it's ready (it can take a while), download the ZIP and import its `listens/<year>/<month>.jsonl` files one by one (read with the ZIP reader from the Spotify upload, `src/lib/stats/zip.ts`). Then a normal sync picks up what came after the export.
  - Later syncs: the listens endpoint from 3 days before `synced_until` (late listens) up to now.
  - Only Avenged Sevenfold listens that match one of our songs are kept (same matcher as the Spotify upload; ListenBrainz often knows the Spotify track, which matches on URI).
- **What's stored:** `plays` rows with `source = 'listenbrainz'`, `ms_played` = the song's length and `is_estimate = true` (minutes = plays × song length), `skipped = null`. The `plays` unique key makes re-reading listens harmless.
- **When it runs:** right after connecting (the browser calls the `syncListenBrainz` server action in a loop with a progress bar, every 30 s while an export is being prepared; it continues later if the tab closes), when `/stats` or Settings > Listening data opens and the last sync is older than 6 hours (on unlocked `/stats` quietly, without a card: `ListenBrainzAutoSync`, #41), on "Sync now", and every night via Vercel Cron (`/api/cron/listenbrainz-sync`, `vercel.json`, needs `CRON_SECRET`; oldest synced first, 4 minute budget per run).
- **Errors:** a token ListenBrainz no longer accepts (only noticed by the export API, which is the only call that needs it) or an account that's gone sets `sync_error = 'token_invalid'`: syncing stops and the ListenBrainz card (Settings > Listening data, or `/stats` while locked) shows the token form to reconnect. Rate limits and outages keep the progress and try again later.
- **Disconnect:** `disconnectListenBrainz` deletes the connection (and so the token) and every ListenBrainz play; Spotify file plays stay.
- **Database:** migration `20261202150000_listenbrainz.sql` adds `listenbrainz` to the `play_source` enum and the `listenbrainz_connections` table. Users can read their own row except `token` (column grants) and delete it; only the server writes it. `lastfm_connections` (from the Last.fm version) is unused now; drop it in a migration once this is live on `main`.

### Combined listening data

Spotify file plays and ListenBrainz plays are stored side by side in `plays` (each `source` has its own unique key). Stats read the merged list from the `listening_plays` view instead (#23, migration `20261202180000_listening_plays.sql`), so a play that's in both sources counts once:

- **Spotify file leads** up to the end of its export end date (Europe/Amsterdam, like every date on `/stats`). Every `spotify_file` play counts.
- **ListenBrainz counts after that**, from the next midnight on (`listening_coverage.listenbrainz_from`). Earlier ListenBrainz plays stay stored (disconnecting still removes them) but don't count.
- **Without a file** ListenBrainz covers everything (no `listening_coverage` row).
- **How far the file reaches** = the latest `listening_imports.export_end_date`, or the latest file play if that's later (an upload that stopped before it finished already stored plays).
- **Exact or estimate:** every row has `is_estimate` (file = real `ms_played`, ListenBrainz = song length). `precisionOf()` / `precisionOfPlays()` in `src/lib/stats/listening.ts` turn that into `exact`, `estimate` or `mixed` for any number.
- `getStatsAccess().coverage` (`getListeningCoverage()`) gives the handover to the app; "Your Spotify data" shows "ListenBrainz from <date>" when both sources are there.
- Both views are `security_invoker`, so RLS on `plays` / `listening_imports` decides whose rows show (only your own for now). `lastfm` plays are left out.

### Listening stats

The unlocked `/stats` page opens with "Your listening" (#24): minutes, plays, top songs and top albums for four ranges.

- **Ranges:** last month / 6 months / last year / lifetime, rolling up to now: from midnight (Europe/Amsterdam) on the same date 30 days, 6 months or 12 months ago (`listeningRangeStart()` in `src/lib/stats/listening-stats.ts`; 31 August minus 6 months = end of February). The range is in the URL (`?range=month|half-year|year`, lifetime is the default and left out), written with `replaceState` like the song filters. All four ranges are loaded on the server at once, so switching tabs is instant. Below `sm` the tabs show short labels (1 mo / 6 mo / 1 yr / All).
- **Data:** DB function `listening_song_totals(p_user_id, p_since)` (migration `20261203090000_listening_stats.sql`, `security definer` behind `can_view_stats` since #30, reads the merged `listening_plays` view from #23) returns one row per song: plays, ms listened, the estimated part of it, first/last play. `loadListeningStats()` (`src/lib/stats/load-listening-stats.ts`, server) calls it once per range and `buildRangeStats()` combines the rows with `getSongs()` into totals, every played song (most plays first, then most minutes, then discography order) and every played album ("x of y songs played").
- **What counts:** a play counts from 30 seconds, like on Spotify. Shorter plays (stored by the upload, #20) still add minutes, to the total and to their album, but a song with only short plays isn't listed.
- **Exact or estimate:** each range has a badge (Exact / Estimate / Partly estimated) and a note explaining it; estimated minutes (ListenBrainz: plays × song length) get a "≈", on the totals and per row.
- **Old data:** without ListenBrainz the stats stop where the Spotify file ends. When that's more than 30 days ago, a "Data up to <date>" notice links to the newer-export upload and the ListenBrainz guide in Settings > Listening data; a range that starts after the file ends says so instead of just "No plays".
- **Profile:** the "Listening stats" card on `/profile` shows the lifetime minutes, plays, top song and top album with a link to `/stats` (still "No listening data yet" without plays).
- UI: `ListeningStatsSection` (server, loads + notice) and `ListeningStats` (client, tabs + lists) in `src/components/stats/`; `ListeningStatsPreview` in `src/components/profile/`. A failed load shows "Couldn't load your stats" and leaves the rest of the page working.

### Fun facts

Each range on `/stats` ends with "Fun facts" (#25), so they follow the selected range like the rest of the stats.

- **Facts:** favourite hour and favourite day (with the play count, share of your plays and a small bar strip), longest streak of days in a row with a play, first play in the range ("Your first ever play" on lifetime), the song played most often on a single day (shown from 2 plays) and the most skipped song.
- **Data:** DB function `listening_fun_facts(p_user_id, p_since)` (migration `20261203120000_listening_fun_facts.sql`, `security definer` behind `can_view_stats` since #30, reads the merged `listening_plays` view from #23) returns one row per range: plays per hour (24) and weekday (7, Monday first), the streak with its first/last day, first play, top replay day and the most skipped song. `loadFunFacts()` (`src/lib/stats/load-listening-stats.ts`) calls it once per range next to the stats; `buildFunFacts()` (`src/lib/stats/fun-facts.ts`, pure) picks the favourites (earliest on a tie) and attaches the songs.
- **What counts:** plays of 30 seconds or more, like the other stats; days and hours in Europe/Amsterdam. ListenBrainz timestamps are real, so these facts are exact for both sources (only ListenBrainz _minutes_ are estimates). Streak and replay ties go to the most recent one.
- **Skips:** every play counts, short ones too. Only the Spotify file records skips (ListenBrainz has none), so a range without Spotify file plays says so; a range with skip info but no skips says "Nothing skipped". Most skips wins, then the highest skip share.
- **Errors:** when only the fun facts fail to load, the card says so and the rest of the stats still show.
- UI: `ListeningFunFacts` in `src/components/stats/listening-fun-facts.tsx`, rendered inside each range tab of `ListeningStats`.

### Listener titles

Every range on `/stats` shows a listener title (#26), and the profile shows the lifetime one.

- **Tiers:** 3 to 15 titles (since #35 stored in `listener_title_tiers` and edited at `/dev/titles`, since #38 tiers can be added and removed there; below are the eight starting values) named after Avenged Sevenfold albums and songs, earned with minutes listened in the range (the same total as the "Minutes" tile, so short plays and ListenBrainz estimates count). Below the first threshold it says "Not earned yet".

  | Tier | Title                 | Month | 6 months |   Year | Lifetime |
  | ---- | --------------------- | ----: | -------: | -----: | -------: |
  | I    | Bat Country Tourist   |     5 |       15 |     30 |       60 |
  | II   | Unholy Confessor      |    15 |       75 |    150 |      300 |
  | III  | Sidewinder            |    45 |      250 |    500 |    1,000 |
  | IV   | City of Evil Resident |   120 |      750 |  1,500 |    3,000 |
  | V    | Nightmare Survivor    |   300 |    1,750 |  3,500 |    7,500 |
  | VI   | Shepherd of Fire      |   600 |    3,500 |  7,000 |   15,000 |
  | VII  | Deathbat Devotee      | 1,000 |    6,000 | 12,000 |   30,000 |
  | VIII | Hail to the King      | 1,800 |   10,000 | 20,000 |   60,000 |

- **Logic:** `src/lib/stats/listener-title.ts` (pure): `listenerTitle(range, msPlayed, tiers)` (tier, next tier, minutes to go, progress), `specialListenerTitle`, `nextTierHint()`, `tierNumeral()` (any level), `LISTENER_EMBLEMS`, `DEFAULT_LISTENER_TIERS` (fallback). The tiers come from `loadListenerTiers()` (`src/lib/stats/listener-tiers.ts`: `"use cache"`, tag `listener-titles`, falls back to the defaults when the table can't be read). Rename or rebalance them in the dev panel; titles themselves aren't stored, they're worked out from the stats on every view.
- **Badge:** a plain shield with the tier's Roman numeral (no band artwork) in the tier's emblem colour (#38, picked per tier in the dev panel): iron, bone, blood, crimson, bronze, gold, and two with a glow and an inner line, hellfire and royal gold. The starting tiers use them in that order. The colours are the `listener_title_emblem` enum, `LISTENER_EMBLEMS` and `EMBLEM_STYLES`: change them together. `ListenerTitleEmblem`, `ListenerTitleBadge` and `ListenerTitleCard` in `src/components/stats/listener-title.tsx` (no hooks, so server and client both render them).
- **/stats:** `ListenerTitleCard` sits at the top of each range tab: title, "Tier n of N" (N = the number of tiers), minutes and a progress bar with "x more minutes to <next title>" (or "Top title reached"). It follows the selected range.
- **Profile:** `ProfileHeader` takes a `listenerTitle` slot; `/profile` streams in `ProfileListenerTitle` (`src/components/profile/profile-listener-title.tsx`) inside `<Suspense>`, a badge linking to `/stats`. It shares one cached lifetime query with the "Listening stats" card (`loadLifetimeStats()` in `load-listening-stats.ts`, React `cache`).

## Deployment

Hosted on [Vercel](https://vercel.com), connected to the GitHub repo:

| Branch                    | Vercel environment | URL                                                                |
| ------------------------- | ------------------ | ------------------------------------------------------------------ |
| `main`                    | Production         | production domain                                                  |
| `Development`             | Preview            | stable branch URL (`<project>-git-development-<scope>.vercel.app`) |
| `feature/*` and other PRs | Preview            | unique URL per deployment, posted on the PR                        |

`vercel.json` pins functions to `dub1` (Dublin), next to the Supabase project. The Node version comes from `engines` in `package.json` (kept in sync with `.nvmrc`).

### Environment variables

Set in Vercel under Project Settings -> Environment Variables:

| Variable                               | Production     | Preview       |
| -------------------------------------- | -------------- | ------------- |
| `NEXT_PUBLIC_SITE_URL`                 | production URL | leave empty   |
| `NEXT_PUBLIC_SUPABASE_URL`             | ✓              | ✓             |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓              | ✓             |
| `SUPABASE_SECRET_KEY`                  | ✓ (sensitive)  | ✓ (sensitive) |
| `CRON_SECRET`                          | ✓ (sensitive)  |               |
| `SPOTIFY_CLIENT_ID`                    | ✓              | ✓             |
| `SPOTIFY_CLIENT_SECRET`                | ✓ (sensitive)  | ✓ (sensitive) |

Without `NEXT_PUBLIC_SITE_URL`, previews use their own branch URL (`src/lib/site-url.ts`). A localhost value is ignored on Vercel (it would put localhost links in the verification emails), so never copy it from `.env.local`. `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them. `CRON_SECRET` protects the nightly ListenBrainz sync (Vercel sends it as a bearer token; crons only run on Production). The Spotify keys are used by `npm run discography:fetch` on your own machine and, since #35, by "Add a release" in the dev panel (optional `SPOTIFY_MARKET`, default NL); without them the panel says Spotify isn't set up.

Supabase Auth needs the deployed URLs too; see [Accounts](#accounts) for the full dashboard setup.

## Project structure

```
src/
  app/          routes, layouts and pages
  components/   reusable UI components
  lib/          helpers, clients and shared logic
  types/        shared types, incl. generated database types
  proxy.ts      runs on every request (Supabase session refresh)
supabase/       config, migrations and seed data
```

## Theme

Dark, crimson and antique gold. Cinzel for headings (`font-display`), Inter for body text (`font-sans`), both via `next/font`.

- **Tokens** live in `src/app/globals.css` in the `@theme` block (Tailwind 4 has no `tailwind.config`). The default Tailwind palette is switched off, so only these colors exist: `ink`, `bone`, `crimson`, `gold`, plus semantic aliases (`background`, `surface`, `surface-raised`, `border`, `border-strong`, `foreground`, `muted`, `subtle`, `primary`, `accent`, `danger`, `success`). Also a type scale (`text-display`, `text-h1`-`text-h3`, `text-eyebrow`), radius, shadows (`shadow-card`, `shadow-raised`, `shadow-glow-crimson`, `shadow-glow-gold`) and two utilities (`text-gold-gradient`, `divider-ornament`).
- **Components** in `src/components/ui` (import from `@/components/ui`): Button (+ `buttonClasses` for links), Card, Input, Select, Tabs, Badge, Modal, Avatar.
- **Style guide:** `/design` shows every token and component. Only in `npm run dev`; it 404s in production.
- **Contrast:** all text pairings used by the components meet WCAG AA (4.5:1), borders and focus rings 3:1. Keep body text on `foreground`/`muted`/`subtle` and don't put `crimson-500` or darker text on dark backgrounds.
- **Branding:** no official band logo or Deathbat as site branding.

## Layout

Every page gets the header, footer and a skip link from `src/app/layout.tsx`. Page content renders inside `<main>`, so pages start with a `Container` (`@/components/layout/container`) and a `PageHeader` (the page's `h1`), not their own `<main>`.

- **Navigation:** sections are listed once in `src/lib/nav.ts` (header, mobile menu and footer all read from it). The current section gets `aria-current="page"`.
- **Header:** `src/components/layout/site-header.tsx`. Shows "Log in" when logged out and your avatar when logged in; on desktop the avatar opens the account menu (`user-menu.tsx`: Your profile, Edit profile, Log out; closes on Escape, outside click, focus leaving and navigation), on mobile it links to `/profile` (`getCurrentUser()` in `src/lib/auth/current-user.ts`, cached per request). That part sits in a `<Suspense>` because `cacheComponents` is on: anything reading cookies must be inside a Suspense boundary (or a route with a `loading.tsx`).
- **Mobile menu:** below `md`. Closes on Escape, on navigation and when the window grows past `md`; locks page scroll while open.
- **States:** `Skeleton` and `EmptyState` in `@/components/ui`. Default page skeleton in `src/app/loading.tsx` (sections can add their own, see `songs/loading.tsx`), plus `error.tsx`, `global-error.tsx` and `not-found.tsx`.

## Page transitions

When a link opens another page, the page content fades over to the new page (about 450 ms). Only the content between header and footer takes part: the header, footer and embers stay as they are, and nothing waits for the animation.

- `PageTransition` (`src/components/layout/page-transition.tsx`) wraps `<main>` in React's `<ViewTransition>`. It only animates navigations that carry the `page` transition type, so `router.refresh()`, server actions and search-as-you-type swap content without a fade.
- Links: always import `Link` from `@/components/link`, not `next/link` (ESLint blocks the import). It adds the transition type to links that open a page (not to `#…` or `?…` links) and remembers the scroll position, so a scrolled page fades out where it was while the new page opens at the top.
- Styles: `page-fade` in `src/app/globals.css`. Browsers without View Transitions, the back/forward buttons and redirects after a form switch instantly. With "reduce motion" there is no animation at all.
- Hovers: cards and buttons only change colour and border (no lift, no glow). Every `transition-*` utility defaults to 200 ms with the `ease-out-soft` curve (`--default-transition-*` in the theme).

## Songs page

`/songs` shows every song as a card. `getSongs()` (`src/lib/songs.ts`) loads all songs with their album once, cached on the server for an hour; the page renders at request time, so builds never need the database.

- **Search, filter and sort** happen in the browser on that list (`src/components/songs/song-browser.tsx`, logic in `src/lib/song-filters.ts`). Search matches every word of the title, ignoring case, accents and apostrophes. Albums can be combined. Sorts: release (oldest/newest first), title (A-Z/Z-A), duration (longest/shortest first).
- **The URL holds the view**, so it can be shared: `/songs?q=bat&album=city-of-evil,nightmare&sort=title`. Defaults are left out, unknown album slugs and sorts are ignored. Changes use `history.replaceState`, so filtering doesn't add back-button steps.
- **Opening a song (#45):** clicking a card (its title is a button stretched over the card; the Spotify link stays a separate link) opens the song as liner notes: cover, album, year, length, Spotify link, its backstory (or "No backstory for this song yet.") and "Copy link". A copy of the card lifts out of the grid, two bat wings (own drawing, `src/components/songs/bat-wing.tsx`, not the Deathbat) unfold and carry it to the middle (~2.6 s), the wings fold away and the card turns over like a record sleeve into the liner notes; closing turns it back, glides it home and sets it down in its slot (`src/components/songs/song-flight.ts`). `prefers-reduced-motion`: a short fade, no wings. Built on the native `<dialog>` (`src/components/songs/song-dialog.tsx`): focus goes to the song title, Esc / the close button / clicking outside closes it, focus returns to the card. Animations use the Web Animations API (so the global reduced-motion CSS rule doesn't cover them; the dialog checks the media query itself).
- **Share links:** an open song is in the URL as `?song=<slug>` (next to the filters), added with `history.pushState`, so Back closes it; a shared link opens `/songs` with that song open. Unknown slugs are dropped from the URL. Song slugs (`songs.slug`, migration `20261210120000_song_backstory.sql`) are made once from the title (`bat-country`; title + album slug when taken, then + id), by a trigger for new songs, and never change, so links keep working when a song is renamed. Helpers in `src/lib/songs-paths.ts` (`songHref`).
- **Backstories** (`songs.backstory`, optional): written by Ryan per song in `/dev/discography/<id>` (no AI-generated text). Plain text up to 2,000 characters; a blank line starts a new paragraph, other whitespace is collapsed (`normalizeBackstory` in `src/lib/song-backstory.ts`, `normalize_backstory()` in the database). Saved with the rest of the song by `dev_update_song` (audit `song.update` with before/after of the backstory), which clears the `songs` cache.

## Dates that matter

#47 (migration `20261210160000_dates_that_matter.sql`). Everything uses Amsterdam time (`amsterdamDay()` in `src/lib/dates-that-matter.ts`, which also holds the rules and the tribute text).

- **28 December:** the home page shows a short tribute to The Rev under the title (`TRIBUTE` in `src/lib/dates-that-matter.ts`; change the text there), and the embers burn calmer on every page: half as many, about half as fast, gold only. `RemembranceDay` (client, mounted from the root layout through `RemembranceGate` while the switch is on) checks the date in the browser and sets `data-remembrance` on `<html>`; `EmberBackground` reads it and listens for `a7x:remembrance`. Checking in the browser keeps the other pages static.
- **Vigil theme:** the tribute has a button ("Light the vigil") that switches the whole site to the "Vigil" theme for that browser until midnight (Amsterdam): moonlit silver instead of gold, deep violet instead of crimson, a cooler blue-black, silver embers. The colours are overrides of the normal shade variables under `:root[data-theme="vigil"]` in `globals.css`, so every component follows. `VigilThemeToggle` (`src/components/dates/vigil-theme-toggle.tsx`) stores the day it was turned on in `localStorage` (`a7x-vigil-theme`); `VIGIL_THEME_SCRIPT` (inline in `<head>` of the root layout, hence `suppressHydrationWarning` on `<html>`) applies it again before paint on every page that day and removes a key from an earlier day. With the anniversaries switch off, `VigilThemeOff` takes it off again.
- **Album anniversaries:** studio albums and EPs with a release date get a line on the home and songs pages on their day: "Nightmare came out 16 years ago today." (the title links to `/songs?album=<slug>`; "is out today" on the day itself; a 29 February release shows on 28 February in other years). `DatesThatMatter` (`src/components/dates/dates-that-matter.tsx`) reads the date per request (`connection()`), so it sits in a `<Suspense>`; the rest of both pages stays static. Dated releases come from `loadDatedReleases()` (`src/lib/release-dates.ts`, cached with the `songs` tag, so a date saved in the panel shows at once; never throws).
- **Release dates** (`albums.release_date`, optional; its year must be `release_year`, checked in the database too): filled in by hand in `/dev/discography/<id>`, because Spotify's dates are often reissue dates. Saved by `dev_update_album` (audit `album.update` with before/after). `/dev/discography` marks studio albums and EPs without a date ("No date").
- **Switch:** "Anniversaries" on `/dev/site` (`site_settings.anniversaries_enabled`, default on) turns the tribute, the calm embers and the anniversary lines off together. Release dates are kept.
- **Preview locally:** put `NEXT_PUBLIC_PREVIEW_DAY=2026-12-28` in `.env.local` and restart `npm run dev`: the site acts as if it's that day (tribute, vigil button and theme, calm embers, anniversaries of releases with a date). Ignored in production builds (also Vercel previews). Remove the line when you're done. On a deployed site, an anniversary can be checked by giving a release today's date in the panel (and changing it back after).

## Hidden achievements

#48 (migration `20261211090000_achievements.sql`). Small rewards that stay hidden ("???") until someone earns them.

- **The set:** 7 quiz answers right in a row; a whole studio album or EP played in one go (every song, not skipped, any order, no song from another release in between and no pause longer than 30 minutes plus the song's length; skipped plays are ignored); following a team member (any role) who follows you back; each of the four hidden words / codes from #46; all easter eggs; and all achievements. Names (A7X song and album titles) and descriptions live in `ACHIEVEMENTS` (`src/lib/achievements/achievements.ts`): reword them there. Descriptions never give an easter egg's word away.
- **Adding one:** a migration that inserts the row in `achievements` (id, category, position) and adds its rule to `claim_achievements`, plus an entry in `ACHIEVEMENTS`. A new easter egg only needs its trigger in `EASTER_EGGS` (`src/lib/easter-eggs.ts`), a row `egg-<id>` with category `eggs` and an entry: egg claims are checked against the rows, no rule needed.
- **Completion badges:** "The Wicked End" (all easter eggs) and "Afterlife" (all achievements) count whatever is in `achievements` and switched on, so they never need changing. Adding an achievement, or turning one back on, takes "Afterlife" away from everyone who doesn't have the new one (and "The Wicked End" too when it's an easter egg), by the trigger `achievements_reset_completion`. They're earned again, with a new toast, once the new one is.
- **Awarded on the server:** `user_achievements` (who, which, `earned_at`, `seen_at`) has no write grants; the only way in is `claim_achievements(p_scope, p_egg)`, which runs the rules on the caller's own data (quiz answers, `listening_plays`, follows + `dev_users`) and adds what they earned, then returns everything not shown yet and marks it seen. The easter eggs happen in the browser, so those are claimed by the browser (`p_egg`): the database only checks the egg id and the login. Good enough for fun, not proof.
- **When it checks:** `AchievementToasts` (client, rendered from the root layout only for logged-in users through `AchievementWatcher`) checks everything once per page load, again when the tab comes back after 10 minutes, and when something asks with `requestAchievementCheck()`: a saved right quiz answer (`quiz`), a found easter egg (`none` + egg), a follow (`social`), new plays from a Spotify upload or a ListenBrainz sync (`listening`). Checks run one at a time through the `claimAchievements` server action (`src/app/achievements/actions.ts`). Plays added by the nightly ListenBrainz cron, or a team member following back, are picked up on the next visit.
- **Toast:** every newly earned achievement shows a small toast at the bottom right ("Achievement unlocked", name, description, "See your achievements"), announced politely to screen readers, gone after 8 seconds (paused while hovered or focused) or with its close button. Each toast shows once, on whichever device checks first.
- **On profiles:** an "Achievements" section at the bottom of `/profile` and `/u/<username>` shows all of them as tiles, earned ones with name, description and date. Others see them through `profile_achievements(user)`: quiz achievements follow the quiz stats setting, listening ones the listening stats setting (#32), the rest are always visible; anything hidden shows as "???". The public profile preview (Profile settings) applies the same rules for the pretend visitor. The dev panel user page has a read-only "Achievements" section for every staff role.
- **Dev panel (owner + devs):** `/dev/achievements` lists every achievement with how many users earned it. **Turn off** hides it everywhere (profiles, toasts, the user page), stops it from being earned and leaves it out of the completion badges; earned rows are kept for when it's turned back on. **Delete** removes it and everyone's earned copy for good (only a migration brings it back). `dev_set_achievement_active` / `dev_delete_achievement` log `achievement.disable` / `achievement.enable` / `achievement.delete` and the actions clear the cached list of switched-on achievements (`updateTag("achievements")`, `loadActiveAchievementIds()` in `src/lib/achievements/load.ts`).

## Privacy and credits

`/privacy` (`src/app/privacy/page.tsx`, static) is the GDPR privacy policy plus the data credits (`/privacy#credits`). Linked from the footer ("Privacy", "Credits"), the sign-up form, the Spotify upload and the ListenBrainz token form.

- **Contact and date** live in `src/lib/privacy.ts` (`PRIVACY_CONTACT_EMAIL`, `PRIVACY_POLICY_UPDATED`). Change the date with every change to the page.
- **Keep it true.** Update the page (and the date) when anything changes in what we store or who processes it: a new table with user data (e.g. follows #29, privacy settings #32, dev tags #33, the dev audit log #36, achievements #48), a new cookie or browser storage key, a new outside service. In particular: when custom SMTP (e.g. Resend) replaces Supabase's mailer, add it under "Services that process your data"; "Who can see your data" says stats are public since #30; rewrite it when #32 adds the privacy settings.
- **Delete listening data** (Settings > Listening data, `/settings/listening-data` since #37, `DeleteListeningData` + `deleteListeningData` in `src/app/account/actions.ts`): with the user's own session, deletes the ListenBrainz connection first (so no sync adds plays afterwards), then all plays (every source), `listening_imports`, `spotify_export_requests` and `lastfm_connections` (drop that line when the table is dropped). Account, profile and quiz answers stay. Stops at the first failure; running it again finishes the job. No migration: these tables already had owner delete policies + grants.
- **Attribution:** song cards on `/songs` link to the track on Spotify (`spotifyWebUrl()` in `src/lib/spotify.ts`; Spotify's developer terms ask for a link back wherever its metadata or cover art is shown), with a credits line under the grid. Listening stats on `/stats` and the profile preview end with `ListeningSources` (`src/components/stats/listening-sources.tsx`): which sources the numbers come from (Spotify file / ListenBrainz, by coverage or by the range's precision), that song info and covers come from Spotify, plus links to credits and privacy.

## Branches

- `main`: production
- `Development`: integration branch, feature branches are merged here
- `feature/<issue>-<name>`: one branch per issue
