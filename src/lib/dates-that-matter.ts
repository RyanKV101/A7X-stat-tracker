/**
 * Dates that matter (#47): the 28 December tribute to The Rev and album anniversaries. Pure, so
 * the pages, the dev panel and the ember background can all use it. The text of the tribute lives
 * here; change it here only.
 */

/** Every date check uses Amsterdam time, like the rest of the site (#19). */
export const DATES_TIME_ZONE = "Europe/Amsterdam";

/**
 * Dev only: `NEXT_PUBLIC_PREVIEW_DAY=2026-12-28` in `.env.local` makes `npm run dev` act as if
 * it's that day (tribute, anniversaries, calm embers, vigil theme). Ignored in production builds
 * (Vercel production and previews), so it can never reach the live site. Restart the dev server
 * after changing it.
 */
const PREVIEW_DAY =
  process.env.NODE_ENV !== "production" ? process.env.NEXT_PUBLIC_PREVIEW_DAY : undefined;

/** A calendar day without a time. `month` is 1-12. */
export type CalendarDay = { year: number; month: number; day: number };

/** The tribute: shown on the home page on its day, and the embers burn calmer site-wide. */
export const TRIBUTE = {
  month: 12,
  day: 28,
  eyebrow: "28 December",
  title: "For The Rev",
  text: "Some people leave a silence. Jimmy left a sound that never stopped: every fill, every wild idea, every song that still grins at you from behind the kit. Play one loud today. He was here, and you can still hear it.",
} as const;

/** Release types that get an anniversary line: studio albums and EPs (Ryan, #47). */
export const ANNIVERSARY_TYPES = ["studio", "ep"] as const;

/** A release with a full date, as the anniversary check needs it. */
export type DatedRelease = {
  slug: string;
  title: string;
  albumType: string;
  /** "YYYY-MM-DD". */
  releaseDate: string;
};

export type Anniversary = { slug: string; title: string; years: number };

/** Today (or `now`) as a calendar day in Amsterdam. */
export function amsterdamDay(now: Date): CalendarDay {
  const preview = PREVIEW_DAY ? parseIsoDay(PREVIEW_DAY) : null;
  if (preview) return preview;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DATES_TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** "YYYY-MM-DD" as a calendar day, or null when it isn't one. */
export function parseIsoDay(text: string): CalendarDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Whether `date` comes round on `today`. A 29 February date is marked on 28 February in other years. */
export function isAnniversaryOf(date: CalendarDay, today: CalendarDay): boolean {
  if (date.month === 2 && date.day === 29 && !isLeapYear(today.year)) {
    return today.month === 2 && today.day === 28;
  }
  return date.month === today.month && date.day === today.day;
}

export function isTributeDay(today: CalendarDay): boolean {
  return today.month === TRIBUTE.month && today.day === TRIBUTE.day;
}

/** The studio albums and EPs released on this day in an earlier year (or today), oldest first. */
export function anniversariesOn(
  today: CalendarDay,
  releases: readonly DatedRelease[],
): Anniversary[] {
  const found: Anniversary[] = [];
  for (const release of releases) {
    if (!(ANNIVERSARY_TYPES as readonly string[]).includes(release.albumType)) continue;
    const date = parseIsoDay(release.releaseDate);
    if (!date || date.year > today.year || !isAnniversaryOf(date, today)) continue;
    found.push({ slug: release.slug, title: release.title, years: today.year - date.year });
  }
  return found.sort((a, b) => b.years - a.years || a.title.localeCompare(b.title));
}

/** The words after the title: "came out 16 years ago today", or "is out today" on the day itself. */
export function anniversaryText(years: number): string {
  if (years <= 0) return "is out today";
  return `came out ${years} ${years === 1 ? "year" : "years"} ago today`;
}

/** "2010-07-27" -> "27 July 2010"; the input as it is when it isn't a date. */
export function formatReleaseDate(text: string): string {
  const day = parseIsoDay(text);
  if (!day) return text;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(day.year, day.month - 1, day.day)));
}

/** Set on `<html>` while the tribute is on (`data-remembrance`); the embers read it. */
export const REMEMBRANCE_ATTRIBUTE = "data-remembrance";

/** Window event fired when `REMEMBRANCE_ATTRIBUTE` is set or removed. */
export const REMEMBRANCE_EVENT = "a7x:remembrance";

/** "2026-12-28" for a calendar day. */
export function isoDay({ year, month, day }: CalendarDay): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * The "Vigil" theme for The Rev (#47): a visitor can switch the site to it from the tribute on
 * 28 December. Stored per browser as the day it was turned on, so it ends by itself at midnight.
 * The colours live in globals.css under `[data-theme="vigil"]`.
 */
export const VIGIL_THEME = "vigil";
export const THEME_ATTRIBUTE = "data-theme";
export const VIGIL_STORAGE_KEY = "a7x-vigil-theme";

/**
 * Runs in `<head>` before the page paints, so a reload on the day doesn't flash the normal colours.
 * Same rules as `isTributeDay` + `amsterdamDay`; keep them in step.
 */
export const VIGIL_THEME_SCRIPT = `(function(){try{var p=new Intl.DateTimeFormat("en-CA",{timeZone:"${DATES_TIME_ZONE}",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());var g=function(t){for(var i=0;i<p.length;i++)if(p[i].type===t)return p[i].value};var d=${JSON.stringify(PREVIEW_DAY && /^\d{4}-\d{2}-\d{2}$/.test(PREVIEW_DAY) ? PREVIEW_DAY : "")}||(g("year")+"-"+g("month")+"-"+g("day"));var k="${VIGIL_STORAGE_KEY}";var s=localStorage.getItem(k);if(s&&s===d&&d.slice(5)==="${String(TRIBUTE.month).padStart(2, "0")}-${String(TRIBUTE.day).padStart(2, "0")}"){document.documentElement.setAttribute("${THEME_ATTRIBUTE}","${VIGIL_THEME}")}else if(s){localStorage.removeItem(k)}}catch(e){}})();`;
