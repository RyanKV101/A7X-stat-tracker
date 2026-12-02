/**
 * Cookie that ties the Last.fm callback to a "Connect Last.fm" click in this browser (#22), so a
 * link to our callback with someone else's token can't connect their Last.fm account to yours.
 * Holds the user id + a random nonce; checked and cleared by the callback.
 */
export const LASTFM_CONNECT_COOKIE = "a7x_lastfm_connect";
export const LASTFM_CONNECT_COOKIE_PATH = "/stats/lastfm";
/** The Last.fm token is valid for 60 minutes; 15 is plenty to click "Yes, allow access". */
export const LASTFM_CONNECT_MAX_AGE = 15 * 60;

export function connectCookieValue(userId: string, nonce: string): string {
  return `${userId}.${nonce}`;
}

export function connectCookieMatches(value: string | undefined, userId: string): boolean {
  if (!value) return false;
  const dot = value.indexOf(".");
  return dot > 0 && value.slice(0, dot) === userId && value.length - dot - 1 >= 16;
}

/** Notices `/stats?lastfm=<notice>` shows after the connect flow. */
export const LASTFM_NOTICES = ["connected", "failed", "expired", "unavailable"] as const;
export type LastfmNotice = (typeof LASTFM_NOTICES)[number];

export function parseLastfmNotice(value: unknown): LastfmNotice | null {
  return typeof value === "string" && (LASTFM_NOTICES as readonly string[]).includes(value)
    ? (value as LastfmNotice)
    : null;
}
