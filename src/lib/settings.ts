/**
 * Where the profile and account settings live (#37). Pure module: safe to import on the server
 * and in the browser.
 *
 * - Profile settings: `/profile/edit` (the editor) and `/profile/preview` (your public profile the
 *   way others see it), switched with two buttons above the banner.
 * - Account settings: one page per section under `/settings`, with a sidebar (a row of tabs on
 *   mobile). `/settings` and the old `/account` redirect to Security (`next.config.ts`).
 */

export const SETTINGS_SECTIONS = [
  { slug: "security", label: "Security", hint: "Email, password, Danger Line" },
  { slug: "privacy", label: "Privacy", hint: "Who can see your stats" },
  { slug: "listening-data", label: "Listening data", hint: "Plays, uploads, connections" },
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]["slug"];

export function settingsHref(section: SettingsSection): string {
  return `/settings/${section}`;
}

/** Where "Account settings" links go. */
export const ACCOUNT_SETTINGS_HREF = settingsHref("security");

/**
 * Where your listening data sources live since #41: ListenBrainz, Spotify data + upload and
 * deleting your listening data. Linked from the bottom of the unlocked /stats page.
 */
export const LISTENING_DATA_HREF = settingsHref("listening-data");

/** Where "Profile settings" links go: the editor first (Ryan's choice). */
export const PROFILE_SETTINGS_HREF = "/profile/edit";
export const PROFILE_PREVIEW_HREF = "/profile/preview";

export const PROFILE_SETTINGS_TABS = [
  { href: PROFILE_SETTINGS_HREF, label: "Edit profile" },
  { href: PROFILE_PREVIEW_HREF, label: "Public profile preview" },
] as const;

/** True on every page that belongs to the account settings. */
export function isAccountSettingsPath(pathname: string): boolean {
  return pathname === "/settings" || pathname.startsWith("/settings/");
}

/** True on both profile settings pages. */
export function isProfileSettingsPath(pathname: string): boolean {
  return PROFILE_SETTINGS_TABS.some((tab) => tab.href === pathname);
}

/**
 * Old anchors that now have a page of their own: `/account#listening-data` (#28, redirected to
 * Security with the hash kept) and `/profile/edit#privacy` (#32). The hash never reaches the
 * server, so these pages forward them in the browser (`LegacyHashRedirect`).
 */
export const LEGACY_SETTINGS_HASHES: Readonly<Record<string, string>> = {
  "#listening-data": settingsHref("listening-data"),
  "#privacy": settingsHref("privacy"),
};

/**
 * Sections that moved from the unlocked /stats page to Settings > Listening data (#41), with the
 * same ids there. Only forwarded while /stats is unlocked: the locked page still has
 * `#listenbrainz`, `#listenbrainz-guide` and `#spotify-upload` itself.
 */
export const MOVED_STATS_HASHES: Readonly<Record<string, string>> = Object.fromEntries(
  ["#listenbrainz", "#listenbrainz-guide", "#spotify-data", "#spotify-upload"].map((hash) => [
    hash,
    `${LISTENING_DATA_HREF}${hash}`,
  ]),
);

export function legacyHashTarget(
  hash: string,
  targets: Readonly<Record<string, string>> = LEGACY_SETTINGS_HASHES,
): string | null {
  return Object.prototype.hasOwnProperty.call(targets, hash) ? targets[hash] : null;
}

/** `?email=` values set by /auth/confirm after an email change link (#18). */
export type EmailNotice = "changed" | "confirm-other" | "link-expired" | null;

export function parseEmailNotice(value: unknown): EmailNotice {
  return value === "changed" || value === "confirm-other" || value === "link-expired"
    ? value
    : null;
}

/** Who the public profile preview pretends to be. */
export const PREVIEW_AUDIENCES = ["fans", "followers"] as const;
export type PreviewAudience = (typeof PREVIEW_AUDIENCES)[number];

export const PREVIEW_AUDIENCE_LABELS: Record<PreviewAudience, string> = {
  fans: "As a fan",
  followers: "As a follower",
};

export function parsePreviewAudience(value: unknown): PreviewAudience {
  return value === "followers" ? "followers" : "fans";
}

export function previewHref(audience: PreviewAudience): string {
  return audience === "fans" ? PROFILE_PREVIEW_HREF : `${PROFILE_PREVIEW_HREF}?as=${audience}`;
}
