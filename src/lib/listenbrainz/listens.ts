import { normalizeSearchText } from "@/lib/song-filters";
import { A7X_ARTIST, type SongMatcher } from "@/lib/stats/spotify-history";

/**
 * Pure logic for the ListenBrainz sync (#22): reading listens from the API and from export files
 * and turning them into plays. No server imports, so it runs in tests too.
 *
 * ListenBrainz knows when a song was played, not always for how long, so every play counts as
 * the full song length and is stored with `is_estimate = true` ("minutes = plays × song
 * duration"). Skips are unknown (`skipped = null`).
 */

/** Listens per call; ListenBrainz's maximum (`MAX_ITEMS_PER_GET`). */
export const LISTENS_PAGE_SIZE = 1000;
/**
 * ListenBrainz asks apps not to page through more than about this many listens; bigger first
 * imports use the export API.
 */
export const PAGED_IMPORT_LIMIT = 10_000;
/** ListenBrainz refuses listens before this (`LISTEN_MINIMUM_TS`, 2002-10-01). */
export const EARLIEST_LISTEN_SECONDS = 1_033_430_400;

export type Listen = {
  /** Unix seconds. */
  listenedAt: number;
  artist: string;
  title: string;
  album: string;
  /** `spotify:track:<id>` when ListenBrainz knows the Spotify track. */
  spotifyUri: string | null;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const SPOTIFY_TRACK =
  /^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/;

/** `https://open.spotify.com/track/<id>` (ListenBrainz's `spotify_id`) -> `spotify:track:<id>`. */
export function spotifyTrackUri(value: unknown): string | null {
  const match = typeof value === "string" ? SPOTIFY_TRACK.exec(value.trim()) : null;
  return match ? `spotify:track:${match[1]}` : null;
}

/** One listen object (API `payload.listens[]` or a line of an export file), or null. */
export function parseListen(value: unknown, nowSeconds = Date.now() / 1000): Listen | null {
  if (!value || typeof value !== "object") return null;
  const listen = value as Record<string, unknown>;
  const listenedAt = listen.listened_at;
  if (typeof listenedAt !== "number" || !Number.isSafeInteger(listenedAt)) return null;
  if (listenedAt < EARLIEST_LISTEN_SECONDS || listenedAt > nowSeconds + 86_400) return null;
  const meta = listen.track_metadata;
  if (!meta || typeof meta !== "object") return null;
  const track = meta as Record<string, unknown>;
  const artist = text(track.artist_name);
  const title = text(track.track_name);
  if (!artist || !title) return null;
  const info = (track.additional_info ?? {}) as Record<string, unknown>;
  return {
    listenedAt,
    artist,
    title,
    album: text(track.release_name),
    spotifyUri: spotifyTrackUri(info.spotify_id),
  };
}

export type ListensPage = {
  /** Listens as returned, newest first. Broken ones are left out. */
  listens: Listen[];
  /** How many listens the API returned (including ones we couldn't read). */
  returned: number;
  /** Oldest `listened_at` on the page (also of unreadable listens), the next `max_ts`. */
  oldest: number | null;
};

/** `GET /1/user/<name>/listens` JSON. Null when it isn't a listens response. */
export function parseListensPage(json: unknown): ListensPage | null {
  if (!json || typeof json !== "object") return null;
  const payload = (json as Record<string, unknown>).payload;
  if (!payload || typeof payload !== "object") return null;
  const raw = (payload as Record<string, unknown>).listens;
  if (!Array.isArray(raw)) return null;
  const listens: Listen[] = [];
  let oldest: number | null = null;
  for (const item of raw) {
    const at = (item as Record<string, unknown> | null)?.listened_at;
    if (typeof at === "number" && Number.isFinite(at) && (oldest === null || at < oldest)) {
      oldest = at;
    }
    const listen = parseListen(item);
    if (listen) listens.push(listen);
  }
  return { listens, returned: raw.length, oldest };
}

/** The lines of an export file `listens/<year>/<month>.jsonl`. */
export function parseListensJsonl(content: string): Listen[] {
  const listens: Listen[] = [];
  for (const line of content.split("\n")) {
    if (!line.trim()) continue;
    try {
      const listen = parseListen(JSON.parse(line));
      if (listen) listens.push(listen);
    } catch {
      // a broken line is skipped
    }
  }
  return listens;
}

const EXPORT_MONTH_FILE = /(?:^|\/)listens\/(\d{4})\/(\d{1,2})\.jsonl$/;

/** `listens/2021/3.jsonl` -> `2021/03` (sortable); null for other files in the export. */
export function exportMonth(fileName: string): string | null {
  const match = EXPORT_MONTH_FILE.exec(fileName);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return `${match[1]}/${String(month).padStart(2, "0")}`;
}

/** A play as stored in `plays` for source `listenbrainz`. */
export type ListenBrainzPlay = { songId: number; playedAt: string; msPlayed: number };

export type CollectedListens = {
  /** Avenged Sevenfold listens matched to one of our songs, no duplicates. */
  plays: ListenBrainzPlay[];
  /** Avenged Sevenfold listens (matched or not). */
  a7xListens: number;
};

const A7X_KEY = normalizeSearchText(A7X_ARTIST);

/**
 * Keeps the Avenged Sevenfold listens of songs we track, with the song length as minutes
 * (`durations`: song id -> ms). Uses the same matcher as the Spotify upload (#20): Spotify URI
 * first (ListenBrainz often knows it), then title + album.
 */
export function collectListens(
  listens: Listen[],
  matchSong: SongMatcher,
  durations: ReadonlyMap<number, number>,
): CollectedListens {
  const plays = new Map<string, ListenBrainzPlay>();
  let a7xListens = 0;
  for (const listen of listens) {
    if (normalizeSearchText(listen.artist) !== A7X_KEY) continue;
    a7xListens++;
    const songId = matchSong({ uri: listen.spotifyUri, title: listen.title, album: listen.album });
    const msPlayed = songId === null ? undefined : durations.get(songId);
    if (songId === null || msPlayed === undefined) continue;
    const playedAt = new Date(listen.listenedAt * 1000).toISOString();
    plays.set(`${songId}|${playedAt}`, { songId, playedAt, msPlayed });
  }
  return { plays: [...plays.values()], a7xListens };
}

/** ListenBrainz user tokens are UUIDs; accept anything token-like and let the API decide. */
export function cleanListenBrainzToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return /^[A-Za-z0-9-]{8,128}$/.test(token) ? token : null;
}

export const LISTENBRAINZ_URL = "https://listenbrainz.org";
export const LISTENBRAINZ_SETTINGS_URL = "https://listenbrainz.org/settings/";
export const LISTENBRAINZ_MUSIC_SERVICES_URL =
  "https://listenbrainz.org/settings/music-services/details/";
export const LISTENBRAINZ_SIGNUP_URL = "https://listenbrainz.org/login/";

export function listenBrainzProfileUrl(username: string): string {
  return `${LISTENBRAINZ_URL}/user/${encodeURIComponent(username)}/`;
}
