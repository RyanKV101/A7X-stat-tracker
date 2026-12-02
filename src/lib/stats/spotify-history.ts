import { normalizeSearchText } from "@/lib/song-filters";

/**
 * Pure logic for the Spotify Extended Streaming History upload (#20): which files to read, which
 * plays to keep and which of our songs they belong to. No browser or server imports, so it runs
 * in the browser (the file never leaves it) and in tests.
 *
 * Only Avenged Sevenfold plays are kept, and of each play only time, ms played, skipped and the
 * matched song id. Everything else in the file (IP address, country, platform/device, user agent,
 * other artists, podcasts) is dropped before anything is sent to the server.
 */

export const A7X_ARTIST = "Avenged Sevenfold";

/** What a play looks like when it's sent to the server. `playedAt` = Spotify's `ts` (ISO, UTC). */
export type ImportPlay = {
  songId: number;
  playedAt: string;
  msPlayed: number;
  skipped: boolean | null;
};

export type MatchableSong = {
  id: number;
  title: string;
  spotifyUri: string | null;
  albumTitle: string;
};

export type UnmatchedTrack = { title: string; album: string; plays: number };

export type HistoryFileKind = "extended" | "basic" | "video" | "other";

// ---------------------------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------------------------

const EXTENDED_FILE = /(^|\/)(Streaming_History_Audio_[^/]*|endsong_\d+)\.json$/i;
const VIDEO_FILE = /(^|\/)Streaming_History_Video_[^/]*\.json$/i;
const BASIC_FILE = /(^|\/)StreamingHistory[^/]*\.json$/i;

/**
 * Classifies a file by its name: the Extended Streaming History audio files
 * (`Streaming_History_Audio_2019-2021_3.json`, or `endsong_0.json` in older exports), its video
 * files (ignored), or the regular one-year "Account data" history (`StreamingHistory_music_0.json`),
 * which doesn't have what we need.
 */
export function classifyHistoryFileName(name: string): HistoryFileKind {
  if (EXTENDED_FILE.test(name)) return "extended";
  if (VIDEO_FILE.test(name)) return "video";
  if (BASIC_FILE.test(name)) return "basic";
  return "other";
}

/** Classifies parsed JSON by its shape, for JSON files with an unexpected name. */
export function classifyHistoryJson(json: unknown): HistoryFileKind {
  if (!Array.isArray(json)) return "other";
  const first: unknown = json.find((item) => item && typeof item === "object");
  if (!first || typeof first !== "object") return json.length === 0 ? "extended" : "other";
  if ("ts" in first && "ms_played" in first) return "extended";
  if ("endTime" in first && "msPlayed" in first) return "basic";
  return "other";
}

// ---------------------------------------------------------------------------------------------
// Matching plays to songs
// ---------------------------------------------------------------------------------------------

/** Version suffixes that are still the same recording, e.g. "Bat Country - 2014 Remaster". */
const SAME_RECORDING =
  /remaster|radio edit|\bedit\b|single version|album version|explicit|\bclean\b|\bmono\b|\bstereo\b|bonus track|deluxe|\bfrom\b/i;
/** Suffixes that mean another recording, which we don't track (see Discography decisions). */
const OTHER_RECORDING =
  /\blive\b|demo|acoustic|instrumental|remix|\bmix\b|karaoke|commentary|jam|alternate|rehearsal|session|orchestral|piano|reprise|cover/i;

const TRAILING_DASH = /^(.+?)\s+-\s+([^-]+)$/;
const TRAILING_BRACKETS = /^(.+?)\s*[([]([^()[\]]+)[)\]]$/;

/**
 * Drops trailing version suffixes that don't change the recording ("Unholy Confessions - 2014
 * Remaster", "Hail to the King (Radio Edit)"). Returns null when nothing could be dropped, or
 * when a suffix says it's a live/demo/alternate version.
 */
export function stripVersionSuffix(title: string): string | null {
  let current = title.trim();
  let changed = false;
  for (;;) {
    const match = TRAILING_DASH.exec(current) ?? TRAILING_BRACKETS.exec(current);
    if (!match) break;
    const suffix = match[2];
    if (OTHER_RECORDING.test(suffix)) return null;
    if (!SAME_RECORDING.test(suffix)) break;
    current = match[1].trim();
    changed = true;
  }
  return changed ? current : null;
}

function hasWord(text: string, word: string): boolean {
  return ` ${text} `.includes(` ${word} `);
}

/**
 * Builds a matcher from our songs. Order of checks:
 * 1. Spotify track URI (exact recording).
 * 2. Title, ignoring case/accents/punctuation ("Almost Easy - Chris Lord-Alge Mix" is a song of
 *    its own, so the full title is tried before suffixes are dropped).
 * 3. Title with same-recording suffixes dropped (remasters, radio edits, deluxe versions...).
 * Titles found on more than one release prefer the release whose name appears in the play's
 * album name. Plays from live albums only match songs whose own album is part of that release
 * name (the 2008 "Live in the LBC & Diamonds in the Rough" still matches the Diamonds B-sides).
 * Returns the song id or null.
 */
export function createSongMatcher(songs: MatchableSong[]) {
  const byUri = new Map<string, number>();
  const byTitle = new Map<string, { id: number; album: string }[]>();
  for (const song of songs) {
    if (song.spotifyUri) byUri.set(song.spotifyUri, song.id);
    const key = normalizeSearchText(song.title);
    const list = byTitle.get(key) ?? [];
    list.push({ id: song.id, album: normalizeSearchText(song.albumTitle) });
    byTitle.set(key, list);
  }

  function pick(title: string, album: string): number | null {
    const candidates = byTitle.get(normalizeSearchText(title));
    if (!candidates) return null;
    const ofRelease = candidates.find((song) => album.includes(song.album));
    if (hasWord(album, "live")) return ofRelease?.id ?? null;
    return (ofRelease ?? candidates[0]).id;
  }

  return function matchSong(track: {
    uri: string | null;
    title: string;
    album: string;
  }): number | null {
    if (track.uri) {
      const id = byUri.get(track.uri);
      if (id !== undefined) return id;
    }
    const album = normalizeSearchText(track.album);
    const exact = pick(track.title, album);
    if (exact !== null) return exact;
    const stripped = stripVersionSuffix(track.title);
    return stripped ? pick(stripped, album) : null;
  };
}

export type SongMatcher = ReturnType<typeof createSongMatcher>;

// ---------------------------------------------------------------------------------------------
// Collecting plays
// ---------------------------------------------------------------------------------------------

const MAX_MS_PLAYED = 24 * 60 * 60 * 1000;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** Spotify's `ts` ("2021-03-04T19:22:10Z") as epoch ms, or null when it isn't a valid date. */
function timestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export type CollectedHistory = {
  /** Avenged Sevenfold plays matched to one of our songs, oldest first, no duplicates. */
  plays: ImportPlay[];
  /** Latest `ts` in the files (any artist, also podcasts): the export's end date. */
  exportEndDate: string | null;
  /** Rows read from the files. */
  totalEntries: number;
  /** Avenged Sevenfold rows (matched or not). */
  a7xEntries: number;
  /** Avenged Sevenfold plays of songs we don't track (live versions etc.), most played first. */
  unmatched: UnmatchedTrack[];
  unmatchedPlays: number;
  /** Same song + same time more than once (overlapping files). */
  duplicates: number;
};

/** Feed it the parsed rows of every extended history file, then read `result()`. */
export class HistoryCollector {
  private readonly plays = new Map<string, ImportPlay>();
  private readonly unmatched = new Map<string, UnmatchedTrack>();
  private latest: number | null = null;
  private totalEntries = 0;
  private a7xEntries = 0;
  private unmatchedPlays = 0;
  private duplicates = 0;
  private readonly artistKey = normalizeSearchText(A7X_ARTIST);
  private readonly matchSong: SongMatcher;

  constructor(matchSong: SongMatcher) {
    this.matchSong = matchSong;
  }

  addEntries(entries: unknown[]): void {
    for (const raw of entries) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as Record<string, unknown>;
      this.totalEntries++;

      const time = timestamp(entry.ts);
      if (time === null) continue;
      if (this.latest === null || time > this.latest) this.latest = time;

      const artist = text(entry.master_metadata_album_artist_name);
      if (!artist || normalizeSearchText(artist) !== this.artistKey) continue;
      const title = text(entry.master_metadata_track_name);
      if (!title) continue;
      this.a7xEntries++;

      const album = text(entry.master_metadata_album_album_name) ?? "";
      const uri = text(entry.spotify_track_uri);
      const songId = this.matchSong({ uri, title, album });

      if (songId === null) {
        this.unmatchedPlays++;
        const key = `${normalizeSearchText(title)}|${normalizeSearchText(album)}`;
        const track = this.unmatched.get(key) ?? { title, album, plays: 0 };
        track.plays++;
        this.unmatched.set(key, track);
        continue;
      }

      const msPlayed =
        typeof entry.ms_played === "number" && Number.isFinite(entry.ms_played)
          ? Math.min(Math.max(Math.round(entry.ms_played), 0), MAX_MS_PLAYED)
          : 0;
      const skipped = typeof entry.skipped === "boolean" ? entry.skipped : null;
      const playedAt = new Date(time).toISOString();
      const key = `${songId}|${playedAt}`;
      if (this.plays.has(key)) {
        this.duplicates++;
        continue;
      }
      this.plays.set(key, { songId, playedAt, msPlayed, skipped });
    }
  }

  result(): CollectedHistory {
    return {
      plays: [...this.plays.values()].sort((a, b) => a.playedAt.localeCompare(b.playedAt)),
      exportEndDate: this.latest === null ? null : new Date(this.latest).toISOString(),
      totalEntries: this.totalEntries,
      a7xEntries: this.a7xEntries,
      unmatched: [...this.unmatched.values()].sort(
        (a, b) => b.plays - a.plays || a.title.localeCompare(b.title),
      ),
      unmatchedPlays: this.unmatchedPlays,
      duplicates: this.duplicates,
    };
  }
}

// ---------------------------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------------------------

/** Plays per server action call: small enough for the 1 MB action body limit (~100 KB). */
export const IMPORT_BATCH_SIZE = 1000;

export function batches<T>(items: T[], size = IMPORT_BATCH_SIZE): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

/** Earliest play we accept: Spotify launched in October 2008. */
export const EARLIEST_PLAY = Date.UTC(2008, 0, 1);

/**
 * Server-side check of one play sent by the browser (#20). Returns the cleaned play or null.
 * `now` = current time in ms; plays more than a day in the future are refused.
 */
export function validateImportPlay(value: unknown, now: number): ImportPlay | null {
  if (!value || typeof value !== "object") return null;
  const play = value as Record<string, unknown>;
  const { songId, playedAt, msPlayed, skipped } = play;
  if (typeof songId !== "number" || !Number.isSafeInteger(songId) || songId <= 0) return null;
  if (typeof playedAt !== "string" || playedAt.length > 40) return null;
  const time = Date.parse(playedAt);
  if (!Number.isFinite(time) || time < EARLIEST_PLAY || time > now + 24 * 60 * 60 * 1000) {
    return null;
  }
  if (typeof msPlayed !== "number" || !Number.isSafeInteger(msPlayed)) return null;
  if (msPlayed < 0 || msPlayed > MAX_MS_PLAYED) return null;
  if (skipped !== null && typeof skipped !== "boolean") return null;
  return { songId, playedAt: new Date(time).toISOString(), msPlayed, skipped };
}

// ---------------------------------------------------------------------------------------------
// Re-uploads (#21)
// ---------------------------------------------------------------------------------------------

export type ExportEndChange =
  /** No earlier upload: the data now runs up to the new file's end date. */
  | { kind: "first"; dataUpTo: string }
  /** The new file goes further than what we had. */
  | { kind: "newer"; dataUpTo: string; previous: string }
  /** Same or older file: "data up to" stays where it was. */
  | { kind: "not-newer"; dataUpTo: string };

/**
 * What a finished upload does to "data up to" (#21). Every upload gets its own
 * `listening_imports` row and "data up to" is the latest end date of all of them, so an older
 * file never moves it back. Both values are ISO timestamps.
 */
export function exportEndChange(previous: string | null, next: string): ExportEndChange {
  if (previous === null) return { kind: "first", dataUpTo: next };
  if (Date.parse(next) > Date.parse(previous)) return { kind: "newer", dataUpTo: next, previous };
  return { kind: "not-newer", dataUpTo: previous };
}
