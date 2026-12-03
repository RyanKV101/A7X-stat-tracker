import type { SongListItem } from "@/lib/songs";

import { precisionOf, type Precision } from "./listening";

/**
 * Listening stats per time range (#24). Pure (no server imports), so the client can use the types
 * and helpers too. The numbers come from the `listening_song_totals` database function (one row
 * per song, read from the merged `listening_plays` view of #23) and are combined here with the
 * cached song list into totals, top songs and top albums.
 */

/** Rolling ranges up to now, in Europe/Amsterdam (the time zone /stats shows dates in). */
export const LISTENING_RANGES = ["month", "half-year", "year", "lifetime"] as const;
export type ListeningRange = (typeof LISTENING_RANGES)[number];

export const DEFAULT_LISTENING_RANGE: ListeningRange = "lifetime";

export const LISTENING_RANGE_LABELS: Record<ListeningRange, string> = {
  month: "Last month",
  "half-year": "6 months",
  year: "Last year",
  lifetime: "Lifetime",
};

/** `?range=` value -> range; unknown or missing values give the default. */
export function parseListeningRange(value: string | null | undefined): ListeningRange {
  return LISTENING_RANGES.find((range) => range === value) ?? DEFAULT_LISTENING_RANGE;
}

/** Search string for a range (`""` for the default, so clean URLs stay clean). */
export function listeningRangeSearch(range: ListeningRange): string {
  return range === DEFAULT_LISTENING_RANGE ? "" : `?range=${range}`;
}

const TIME_ZONE = "Europe/Amsterdam";

/** Calendar date of `date` in Europe/Amsterdam. */
function zonedDate(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** Offset of Europe/Amsterdam from UTC at `utcMs`, in ms (+1 h in winter, +2 h in summer). */
function zoneOffset(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Midnight in Europe/Amsterdam on a calendar date (month 1-12, day may overflow like Date.UTC). */
function zonedMidnight(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - zoneOffset(guess);
  // Re-check at the result: the offset can differ when a DST switch falls in between.
  return new Date(guess - zoneOffset(first));
}

/** `{ year, month }` shifted back by `months`, with the day clamped to that month's length. */
function monthsBack(
  { year, month, day }: { year: number; month: number; day: number },
  months: number,
) {
  const index = year * 12 + (month - 1) - months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return { year: targetYear, month: targetMonth, day: Math.min(day, lastDay) };
}

/**
 * Where a range starts: midnight (Europe/Amsterdam) on the same calendar date 30 days, 6 months
 * or 12 months ago, so "last month" on 3 December runs from 3 November up to now. Null for
 * lifetime. 31 August minus 6 months = 28/29 February.
 */
export function listeningRangeStart(range: ListeningRange, now: Date): Date | null {
  const today = zonedDate(now);
  switch (range) {
    case "month":
      return zonedMidnight(today.year, today.month, today.day - 30);
    case "half-year": {
      const start = monthsBack(today, 6);
      return zonedMidnight(start.year, start.month, start.day);
    }
    case "year": {
      const start = monthsBack(today, 12);
      return zonedMidnight(start.year, start.month, start.day);
    }
    case "lifetime":
      return null;
  }
}

/** One row of `listening_song_totals`. */
export type SongTotalsRow = {
  song_id: number;
  plays: number;
  ms_played: number;
  estimated_ms: number;
};

type Amounts = {
  /** Plays of at least 30 seconds (Spotify's rule; ListenBrainz plays always count). */
  plays: number;
  /** All listening time, short plays included. */
  msPlayed: number;
  /** The estimated part of `msPlayed` (ListenBrainz: song length per play). */
  estimatedMs: number;
};

export type SongStat = Amounts & {
  songId: number;
  title: string;
  albumTitle: string;
  albumSlug: string;
  coverUrl: string | null;
};

export type AlbumStat = Amounts & {
  albumId: number;
  slug: string;
  title: string;
  releaseYear: number;
  coverUrl: string | null;
  /** Songs of this release with at least one counted play in the range. */
  songsPlayed: number;
  songCount: number;
};

export type RangeStats = Amounts & {
  range: ListeningRange;
  /** ISO start of the range, null for lifetime. */
  since: string | null;
  /** Exact / estimate / mixed for the minutes, null when nothing was played. */
  precision: Precision | null;
  /** Different songs with a counted play. */
  songsPlayed: number;
  /** Every song with a counted play, most played first. */
  songs: SongStat[];
  /** Every release with a counted play, most played first. */
  albums: AlbumStat[];
};

/** Minutes for display (rounded down below one minute shows as "0"). */
export function msToMinutes(ms: number): number {
  return Math.round(ms / 60_000);
}

/** Exact / estimate / mixed for an amount of listening time. */
export function precisionOfMs({ msPlayed, estimatedMs }: Amounts): Precision | null {
  if (msPlayed <= 0) return null;
  return precisionOf({ exact: msPlayed - estimatedMs, estimated: estimatedMs });
}

/** Most plays first, then most time, then discography order (`order`). */
function byPlays<T extends Amounts>(order: (item: T) => number) {
  return (a: T, b: T) => b.plays - a.plays || b.msPlayed - a.msPlayed || order(a) - order(b);
}

/**
 * Totals, top songs and top albums for one range. `songs` is `getSongs()` (discography order);
 * rows for songs that aren't in it (deleted on a re-seed) are left out.
 */
export function buildRangeStats(
  range: ListeningRange,
  since: Date | null,
  rows: readonly SongTotalsRow[],
  songs: readonly SongListItem[],
): RangeStats {
  const songIndex = new Map(songs.map((song, index) => [song.id, { song, index }]));
  const songCounts = new Map<number, number>();
  for (const song of songs) songCounts.set(song.album.id, (songCounts.get(song.album.id) ?? 0) + 1);

  const totals: Amounts = { plays: 0, msPlayed: 0, estimatedMs: 0 };
  const songStats: (SongStat & { order: number })[] = [];
  const albums = new Map<number, AlbumStat & { order: number }>();

  for (const row of rows) {
    const entry = songIndex.get(row.song_id);
    if (!entry) continue;
    const { song, index } = entry;
    const amounts: Amounts = {
      plays: Math.max(0, row.plays),
      msPlayed: Math.max(0, row.ms_played),
      estimatedMs: Math.min(Math.max(0, row.estimated_ms), Math.max(0, row.ms_played)),
    };
    totals.plays += amounts.plays;
    totals.msPlayed += amounts.msPlayed;
    totals.estimatedMs += amounts.estimatedMs;
    // A song with only short plays adds minutes (to the total and its album) but isn't listed.
    if (amounts.plays > 0) {
      songStats.push({
        ...amounts,
        songId: song.id,
        title: song.title,
        albumTitle: song.album.title,
        albumSlug: song.album.slug,
        coverUrl: song.album.coverUrl,
        order: index,
      });
    }

    const album = albums.get(song.album.id) ?? {
      albumId: song.album.id,
      slug: song.album.slug,
      title: song.album.title,
      releaseYear: song.album.releaseYear,
      coverUrl: song.album.coverUrl,
      plays: 0,
      msPlayed: 0,
      estimatedMs: 0,
      songsPlayed: 0,
      songCount: songCounts.get(song.album.id) ?? 0,
      order: index,
    };
    album.plays += amounts.plays;
    album.msPlayed += amounts.msPlayed;
    album.estimatedMs += amounts.estimatedMs;
    if (amounts.plays > 0) album.songsPlayed += 1;
    album.order = Math.min(album.order, index);
    albums.set(song.album.id, album);
  }

  const strip = <T extends { order: number }>(item: T): Omit<T, "order"> => {
    const copy: Partial<T> = { ...item };
    delete copy.order;
    return copy as Omit<T, "order">;
  };
  return {
    range,
    since: since?.toISOString() ?? null,
    ...totals,
    precision: precisionOfMs(totals),
    songsPlayed: songStats.length,
    songs: songStats.sort(byPlays((s) => s.order)).map(strip),
    albums: [...albums.values()]
      .filter((album) => album.plays > 0)
      .sort(byPlays((a) => a.order))
      .map(strip),
  };
}

/** 12345 -> "12,345" (same style as the quiz stats). */
export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/** Minutes as text, with "≈" in front when (part of) the time is estimated. */
export function formatMinutes(amounts: Amounts): string {
  const minutes = formatCount(msToMinutes(amounts.msPlayed));
  return amounts.estimatedMs > 0 ? `≈ ${minutes}` : minutes;
}

/** "About 52 hours" for 2 hours and more, else null (minutes say enough). */
export function hoursHint(msPlayed: number): string | null {
  const hours = Math.round(msPlayed / 3_600_000);
  return msPlayed >= 2 * 3_600_000 ? `About ${formatCount(hours)} hours` : null;
}

export const PRECISION_LABELS: Record<Precision, string> = {
  exact: "Exact",
  estimate: "Estimate",
  mixed: "Partly estimated",
};
