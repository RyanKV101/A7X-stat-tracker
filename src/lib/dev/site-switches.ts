/**
 * Pure rules of the site switches page (#36), shared by the form and the server actions. Same
 * rules as `dev_set_feature` / `dev_update_announcement` in `20261209090000_dev_dashboard.sql`
 * (`anniversaries` since #47, `20261210160000_dates_that_matter.sql`).
 */

import type { SiteSettings } from "@/lib/site-settings";

export const SITE_FEATURES = ["signups", "spotify_uploads", "anniversaries"] as const;
export type SiteFeature = (typeof SITE_FEATURES)[number];

export function isSiteFeature(value: unknown): value is SiteFeature {
  return typeof value === "string" && (SITE_FEATURES as readonly string[]).includes(value);
}

export const SITE_FEATURE_INFO: Record<
  SiteFeature,
  { label: string; description: string; offEffect: string }
> = {
  signups: {
    label: "Sign-ups",
    description: "New fans can create an account.",
    offEffect:
      "The sign-up page says sign-ups are closed and new accounts are refused. Existing users can still log in. Accounts you add in the Supabase dashboard still work.",
  },
  spotify_uploads: {
    label: "Spotify uploads",
    description: "Fans can upload their Spotify listening history on the stats page.",
    offEffect:
      "The upload on the stats page is replaced by a notice and new Spotify plays are refused. Plays that are already stored, and the ListenBrainz sync, aren't affected.",
  },
  anniversaries: {
    label: "Anniversaries",
    description:
      "On 28 December the home page shows the tribute to The Rev and the embers burn calmer. Studio albums and EPs with a release date get a line on the home and songs pages on their day.",
    offEffect:
      "No tribute and no anniversary lines; the embers stay as they always are. Release dates are kept.",
  },
};

/** Whether a feature is on in the settings. */
export function siteFeatureOn(settings: SiteSettings, feature: SiteFeature): boolean {
  switch (feature) {
    case "signups":
      return settings.signupsEnabled;
    case "spotify_uploads":
      return settings.spotifyUploadsEnabled;
    case "anniversaries":
      return settings.anniversariesEnabled;
  }
}

/** Longest announcement, in characters after trimming. */
export const ANNOUNCEMENT_MAX = 200;

/** Trims and collapses whitespace (incl. newlines) to single spaces, like the database. */
export function normalizeAnnouncement(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** What's wrong with the banner input, or null. Expects normalized text. */
export function announcementError(enabled: boolean, text: string): string | null {
  if (text.length === 0) return enabled ? "Write the text of the banner." : null;
  if ([...text].length > ANNOUNCEMENT_MAX) {
    return `Keep it to ${ANNOUNCEMENT_MAX} characters.`;
  }
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || (code >= 127 && code < 160)) return "Remove the special characters.";
  }
  return null;
}
