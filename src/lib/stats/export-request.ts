/**
 * Pure helpers for the "Waiting for your Spotify export" state on /stats (#19). No server
 * imports, so they work on the server and in the browser.
 */

export const SPOTIFY_PRIVACY_URL = "https://www.spotify.com/account/privacy/";
export const LASTFM_APPLICATIONS_URL = "https://www.last.fm/settings/applications";
export const LASTFM_SIGNUP_URL = "https://www.last.fm/join";

/** Spotify says the Extended Streaming History can take up to 30 days. */
export const SPOTIFY_EXPORT_MAX_DAYS = 30;

/**
 * Dates on the stats page are shown as calendar days in this zone (the app's fans are mostly
 * Dutch). Server and browser format the same way, so there's no hydration mismatch.
 */
export const STATS_TIME_ZONE = "Europe/Amsterdam";

const DAY_MS = 86_400_000;

/** Calendar day of `date` in STATS_TIME_ZONE, as days since 1970-01-01. */
function dayNumber(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: STATS_TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / DAY_MS;
}

/** Midnight UTC of a day number, for formatting a calendar day without zone shifts. */
function dayToUtcDate(day: number): Date {
  return new Date(day * DAY_MS);
}

export type ExportWait = {
  requestedAt: Date;
  /** Calendar days since the request (0 = requested today). */
  daysWaiting: number;
  /** Request day + 30 days, as midnight UTC of that calendar day. */
  expectedBy: Date;
  /** More than 30 days ago: time to check spam or request it again. */
  overdue: boolean;
};

/** Null for a missing or unparsable date. */
export function exportWait(requestedAt: string | null | undefined, now: Date): ExportWait | null {
  if (!requestedAt) return null;
  const requested = new Date(requestedAt);
  if (Number.isNaN(requested.getTime())) return null;

  const requestDay = dayNumber(requested);
  // A clock that's a bit off shouldn't give "-1 days".
  const daysWaiting = Math.max(0, dayNumber(now) - requestDay);
  return {
    requestedAt: requested,
    daysWaiting,
    expectedBy: dayToUtcDate(requestDay + SPOTIFY_EXPORT_MAX_DAYS),
    overdue: daysWaiting > SPOTIFY_EXPORT_MAX_DAYS,
  };
}

/** "1 December 2026" in STATS_TIME_ZONE. */
export function formatStatsDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: STATS_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** "2 December 2026 at 14:05" in STATS_TIME_ZONE, e.g. when Last.fm last synced (#22). */
export function formatStatsDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: STATS_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** "1 December 2026" for a calendar day from `exportWait` (midnight UTC). */
export function formatCalendarDay(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** "today", "yesterday", "3 days ago" */
export function daysAgo(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function icsDate(date: Date): string {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

function icsTimestamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** Escapes text for an iCalendar TEXT value (RFC 5545 3.3.11). */
function icsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** Folds a content line at 75 octets (RFC 5545 3.1); continuation lines start with a space. */
function icsFold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/**
 * A one-event calendar file: an all-day reminder on the day the export should be there at the
 * latest, linking back to the stats page. Lines end with CRLF, as the spec wants.
 */
export function exportReminderIcs(wait: ExportWait, statsUrl: string): string {
  const end = new Date(wait.expectedBy.getTime() + DAY_MS);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//A7X Stat Tracker//Spotify export reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:spotify-export-${wait.requestedAt.getTime()}@a7x-stat-tracker`,
    `DTSTAMP:${icsTimestamp(wait.requestedAt)}`,
    `DTSTART;VALUE=DATE:${icsDate(wait.expectedBy)}`,
    `DTEND;VALUE=DATE:${icsDate(end)}`,
    `SUMMARY:${icsText("Upload your Spotify history to A7X Stat Tracker")}`,
    `DESCRIPTION:${icsText(
      `Your Spotify Extended Streaming History should have arrived by now (requested on ${formatStatsDate(wait.requestedAt)}). Download it from Spotify's email and upload it here: ${statsUrl}\nNo email? Check your spam folder or request it again.`,
    )}`,
    `URL:${statsUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

/** `href` for a download link with the reminder. */
export function exportReminderHref(wait: ExportWait, statsUrl: string): string {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(exportReminderIcs(wait, statsUrl))}`;
}
