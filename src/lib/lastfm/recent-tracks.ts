import { normalizeSearchText } from "@/lib/song-filters";
import { A7X_ARTIST, type SongMatcher, type UnmatchedTrack } from "@/lib/stats/spotify-history";

/**
 * Pure logic for the Last.fm sync (#22): reading a `user.getRecentTracks` page and turning it into
 * plays. No server imports, so it runs in tests too.
 *
 * Last.fm only knows that a song was played, not for how long, so every play counts as the full
 * song length and is stored with `is_estimate = true` ("minutes = plays × song duration").
 * Skips are unknown (`skipped = null`).
 */

/** Scrobbles per page; 200 is Last.fm's maximum for `user.getRecentTracks`. */
export const LASTFM_PAGE_SIZE = 200;

/** Last.fm launched in 2002; anything earlier is a broken timestamp. */
export const EARLIEST_SCROBBLE = Date.UTC(2002, 0, 1);

export type Scrobble = {
  artist: string;
  title: string;
  album: string;
  /** Epoch ms. */
  playedAt: number;
};

export type RecentTracksPage = {
  page: number;
  totalPages: number;
  total: number;
  /** Scrobbles on this page, without the "now playing" track (it has no time yet). */
  scrobbles: Scrobble[];
};

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "#text" in value) {
    const inner = (value as Record<string, unknown>)["#text"];
    return typeof inner === "string" ? inner.trim() : "";
  }
  return "";
}

function int(value: unknown): number | null {
  const number =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(number) ? number : null;
}

/**
 * Reads the JSON of `user.getRecentTracks` (`format=json`). Returns null when it isn't a
 * recent-tracks response. Quirks handled: one track comes as an object instead of an array, the
 * "now playing" track has no `date`, numbers are strings.
 */
export function parseRecentTracks(json: unknown, now = Date.now()): RecentTracksPage | null {
  if (!json || typeof json !== "object") return null;
  const root = (json as Record<string, unknown>).recenttracks;
  if (!root || typeof root !== "object") return null;
  const recent = root as Record<string, unknown>;
  const attr = (recent["@attr"] ?? {}) as Record<string, unknown>;

  const page = int(attr.page) ?? 1;
  const totalPages = int(attr.totalPages) ?? 0;
  const total = int(attr.total) ?? 0;
  if (page < 0 || totalPages < 0 || total < 0) return null;

  const raw = recent.track;
  const tracks: unknown[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
  const scrobbles: Scrobble[] = [];
  for (const item of tracks) {
    if (!item || typeof item !== "object") continue;
    const track = item as Record<string, unknown>;
    const trackAttr = track["@attr"] as Record<string, unknown> | undefined;
    if (trackAttr?.nowplaying === "true" || trackAttr?.nowplaying === true) continue;
    const date = track.date as Record<string, unknown> | undefined;
    const seconds = int(date?.uts);
    if (seconds === null) continue;
    const playedAt = seconds * 1000;
    if (playedAt < EARLIEST_SCROBBLE || playedAt > now + 86_400_000) continue;
    const artist = text(track.artist);
    const title = text(track.name);
    if (!artist || !title) continue;
    scrobbles.push({ artist, title, album: text(track.album), playedAt });
  }
  return { page, totalPages, total, scrobbles };
}

/** A play as stored in `plays` for source `lastfm`. */
export type LastfmPlay = { songId: number; playedAt: string; msPlayed: number };

export type CollectedScrobbles = {
  /** Avenged Sevenfold scrobbles matched to one of our songs, no duplicates. */
  plays: LastfmPlay[];
  /** Avenged Sevenfold scrobbles (matched or not). */
  a7xScrobbles: number;
  /** Avenged Sevenfold scrobbles of songs we don't track (live versions etc.). */
  unmatched: UnmatchedTrack[];
};

const A7X_KEY = normalizeSearchText(A7X_ARTIST);

/**
 * Keeps the Avenged Sevenfold scrobbles of songs we track, with the song length as minutes
 * (`durations`: song id -> ms). Uses the same matcher as the Spotify upload (#20), without a URI.
 */
export function collectScrobbles(
  scrobbles: Scrobble[],
  matchSong: SongMatcher,
  durations: ReadonlyMap<number, number>,
): CollectedScrobbles {
  const plays = new Map<string, LastfmPlay>();
  const unmatched = new Map<string, UnmatchedTrack>();
  let a7xScrobbles = 0;

  for (const scrobble of scrobbles) {
    if (normalizeSearchText(scrobble.artist) !== A7X_KEY) continue;
    a7xScrobbles++;
    const songId = matchSong({ uri: null, title: scrobble.title, album: scrobble.album });
    const msPlayed = songId === null ? undefined : durations.get(songId);
    if (songId === null || msPlayed === undefined) {
      const key = `${normalizeSearchText(scrobble.title)}|${normalizeSearchText(scrobble.album)}`;
      const track = unmatched.get(key) ?? {
        title: scrobble.title,
        album: scrobble.album,
        plays: 0,
      };
      track.plays++;
      unmatched.set(key, track);
      continue;
    }
    const playedAt = new Date(scrobble.playedAt).toISOString();
    plays.set(`${songId}|${playedAt}`, { songId, playedAt, msPlayed });
  }

  return { plays: [...plays.values()], a7xScrobbles, unmatched: [...unmatched.values()] };
}

/**
 * How far a sync run is, for the progress bar: pages done out of the run's total. A run reads
 * pages from `totalPages` down to 1, `nextPage` is the next one to read.
 */
export function syncProgress(nextPage: number | null, totalPages: number | null) {
  if (nextPage === null || !totalPages) return null;
  const done = Math.min(Math.max(totalPages - nextPage, 0), totalPages);
  return { done, total: totalPages };
}

/** Last.fm usernames: 2-15 letters, digits, `_` or `-`, starting with a letter. Loose check. */
export function isLastfmUsername(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value);
}

export function lastfmProfileUrl(username: string): string {
  return `https://www.last.fm/user/${encodeURIComponent(username)}`;
}
