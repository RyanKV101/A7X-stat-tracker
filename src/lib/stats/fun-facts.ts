import type { SongListItem } from "@/lib/songs";

/**
 * Fun facts about your listening per time range (#25). Pure (no server imports), so the client
 * can use the types and formatters too. The data comes from the `listening_fun_facts` database
 * function (one row per range, read from the merged `listening_plays` view of #23); days and
 * hours are in Europe/Amsterdam. Facts are about plays of at least 30 seconds, except skips.
 */

/** One row of `listening_fun_facts`. */
export type FunFactsRow = {
  hour_plays: readonly number[] | null;
  weekday_plays: readonly number[] | null;
  longest_streak_days: number | null;
  streak_start: string | null;
  streak_end: string | null;
  first_song_id: number | null;
  first_played_at: string | null;
  replay_song_id: number | null;
  replay_day: string | null;
  replay_plays: number | null;
  has_skip_data: boolean | null;
  skipped_song_id: number | null;
  skipped_count: number | null;
  skipped_song_plays: number | null;
};

export type FactSong = {
  songId: number;
  title: string;
  albumTitle: string;
  coverUrl: string | null;
};

export type FunFacts = {
  /** Plays of at least 30 seconds in the range (sum of `hourPlays`). */
  countedPlays: number;
  /** Plays per hour of the day, index 0-23. */
  hourPlays: number[];
  /** Plays per day of the week, index 0 = Monday ... 6 = Sunday. */
  weekdayPlays: number[];
  /** Most plays; the earliest hour on a tie. Null without plays. */
  favouriteHour: { hour: number; plays: number } | null;
  /** Most plays; the earliest weekday (Monday first) on a tie. Null without plays. */
  favouriteWeekday: { weekday: number; plays: number } | null;
  /** Most days in a row with a play. `start` / `end` are calendar days (YYYY-MM-DD). */
  streak: { days: number; start: string; end: string } | null;
  /** First play in the range (lifetime: your first ever). */
  firstPlay: { song: FactSong; playedAt: string } | null;
  /** Most plays of one song on one day; only when that's at least 2. */
  replay: { song: FactSong; day: string; plays: number } | null;
  /**
   * Most skipped song. "no-data": no play in the range has skip info (only the Spotify file
   * records skips); "none": there is skip info but nothing was skipped.
   */
  skips:
    | { status: "no-data" }
    | { status: "none" }
    | { status: "skipped"; song: FactSong; skips: number; plays: number };
};

/** Numbers from Postgres bigint arrays, padded / cut to `length`, never negative. */
function counts(values: readonly number[] | null, length: number): number[] {
  return Array.from({ length }, (_, index) => Math.max(0, Number(values?.[index] ?? 0) || 0));
}

/** Index + value of the highest count (first one on a tie), null when all are 0. */
function peak(values: readonly number[]): { index: number; plays: number } | null {
  let best: { index: number; plays: number } | null = null;
  for (let index = 0; index < values.length; index += 1) {
    const plays = values[index];
    if (plays > 0 && (!best || plays > best.plays)) best = { index, plays };
  }
  return best;
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Combines a `listening_fun_facts` row with `getSongs()`. Songs that aren't in the list any more
 * (deleted on a re-seed) leave their fact empty instead of showing an unknown song.
 */
export function buildFunFacts(row: FunFactsRow | null, songs: readonly SongListItem[]): FunFacts {
  const byId = new Map(songs.map((song) => [song.id, song]));
  const song = (id: number | null | undefined): FactSong | null => {
    const found = id == null ? undefined : byId.get(Number(id));
    return found
      ? {
          songId: found.id,
          title: found.title,
          albumTitle: found.album.title,
          coverUrl: found.album.coverUrl,
        }
      : null;
  };

  const hourPlays = counts(row?.hour_plays ?? null, 24);
  const weekdayPlays = counts(row?.weekday_plays ?? null, 7);
  const hour = peak(hourPlays);
  const weekday = peak(weekdayPlays);

  const streakDays = Math.max(0, Number(row?.longest_streak_days ?? 0) || 0);
  const streak =
    streakDays > 0 &&
    row?.streak_start &&
    row.streak_end &&
    DAY_PATTERN.test(row.streak_start) &&
    DAY_PATTERN.test(row.streak_end)
      ? { days: streakDays, start: row.streak_start, end: row.streak_end }
      : null;

  const firstSong = song(row?.first_song_id);
  const firstPlay =
    firstSong && row?.first_played_at ? { song: firstSong, playedAt: row.first_played_at } : null;

  const replaySong = song(row?.replay_song_id);
  const replayPlays = Number(row?.replay_plays ?? 0) || 0;
  const replay =
    replaySong && row?.replay_day && DAY_PATTERN.test(row.replay_day) && replayPlays >= 2
      ? { song: replaySong, day: row.replay_day, plays: replayPlays }
      : null;

  let skips: FunFacts["skips"] = { status: "no-data" };
  if (row?.has_skip_data) {
    const skippedSong = song(row.skipped_song_id);
    const skipCount = Number(row.skipped_count ?? 0) || 0;
    skips =
      skippedSong && skipCount > 0
        ? {
            status: "skipped",
            song: skippedSong,
            skips: skipCount,
            plays: Math.max(skipCount, Number(row.skipped_song_plays ?? 0) || 0),
          }
        : { status: "none" };
  }

  return {
    countedPlays: hourPlays.reduce((sum, plays) => sum + plays, 0),
    hourPlays,
    weekdayPlays,
    favouriteHour: hour && { hour: hour.index, plays: hour.plays },
    favouriteWeekday: weekday && { weekday: weekday.index, plays: weekday.plays },
    streak,
    firstPlay,
    replay,
    skips,
  };
}

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** 21 -> "21:00–22:00", 23 -> "23:00–00:00". */
export function formatHourRange(hour: number): string {
  const pad = (value: number) => `${String(value % 24).padStart(2, "0")}:00`;
  return `${pad(hour)}–${pad(hour + 1)}`;
}

/** Whole percent of `part` in `total` ("<1%" for a small non-zero share), null when total is 0. */
export function formatShare(part: number, total: number): string | null {
  if (total <= 0) return null;
  const percent = Math.round((part / total) * 100);
  return percent === 0 && part > 0 ? "<1%" : `${percent}%`;
}

function dayToDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date));
}

/** "6 June 2024" for a calendar day (YYYY-MM-DD), without time zone shifts. */
export function formatFactDay(day: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dayToDate(day));
}

/** "3 – 14 November 2026", "28 October – 2 November 2026", "30 Dec 2025 – 2 Jan 2026" style. */
export function formatFactDayRange(start: string, end: string): string {
  if (start === end) return formatFactDay(start);
  const a = dayToDate(start);
  const b = dayToDate(end);
  const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(date);
  const endText = formatFactDay(end);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${formatFactDay(start)} – ${endText}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) {
    return `${format(a, { day: "numeric", month: "long" })} – ${endText}`;
  }
  return `${format(a, { day: "numeric" })} – ${endText}`;
}
