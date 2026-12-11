import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { createPublicClient } from "@/lib/supabase/public";

/** Cache tag of the site settings (#36); the dev panel clears it after every change. */
export const SITE_SETTINGS_TAG = "site-settings";

/** Feature switches and the announcement banner from `site_settings` (#36). */
export type SiteSettings = {
  signupsEnabled: boolean;
  spotifyUploadsEnabled: boolean;
  /** The 28 December tribute and album anniversaries (#47). */
  anniversariesEnabled: boolean;
  announcementEnabled: boolean;
  /** Kept while the banner is off, so it can be turned on again with the same text. */
  announcementText: string | null;
  updatedAt: string | null;
};

/** Everything on, no banner: what the site does when the settings can't be read. */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  signupsEnabled: true,
  spotifyUploadsEnabled: true,
  anniversariesEnabled: true,
  announcementEnabled: false,
  announcementText: null,
  updatedAt: null,
};

/**
 * The settings row, cached on the server for an hour; `updateTag(SITE_SETTINGS_TAG)` clears it, so
 * a switch takes effect on the next request. Null when the row can't be read; that answer is only
 * cached for a minute (the "minutes" profile), so requests after that try again. (It doesn't throw: an error inside a cached
 * function fails the prerender of every page, e.g. a build before the migration is pushed.) The
 * database enforces the switches itself (sign-up trigger, upload policies), so a stale cache only
 * shows the wrong message, it never lets anything through.
 */
export async function getSiteSettings(): Promise<SiteSettings | null> {
  "use cache";
  cacheTag(SITE_SETTINGS_TAG);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("site_settings")
    .select(
      "signups_enabled, spotify_uploads_enabled, anniversaries_enabled, announcement_enabled, announcement_text, updated_at",
    )
    .maybeSingle();
  if (error) {
    cacheLife("minutes");
    return null;
  }
  cacheLife("hours");
  if (!data) return DEFAULT_SITE_SETTINGS;
  return {
    signupsEnabled: data.signups_enabled,
    spotifyUploadsEnabled: data.spotify_uploads_enabled,
    anniversariesEnabled: data.anniversaries_enabled,
    announcementEnabled: data.announcement_enabled,
    announcementText: data.announcement_text,
    updatedAt: data.updated_at,
  };
}

/**
 * The settings for pages and actions: the database's, or the defaults (everything on, no banner)
 * when they can't be loaded; a banner or a switch is never worth an error page.
 */
export async function loadSiteSettings(): Promise<SiteSettings> {
  try {
    return (await getSiteSettings()) ?? DEFAULT_SITE_SETTINGS;
  } catch (error) {
    unstable_rethrow(error);
    return DEFAULT_SITE_SETTINGS;
  }
}
