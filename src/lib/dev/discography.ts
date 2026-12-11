import type { Database } from "@/types/database.types";

import { parseIsoDay } from "@/lib/dates-that-matter";
import { backstoryError } from "@/lib/song-backstory";

import { normalizeContentText, slugify, SLUG_PATTERN } from "./quiz";

/**
 * Rules for the discography in the dev panel (#35): the same checks as `scripts/discography/seed.mts`
 * and the database functions (`album_values`, `song_values` in `20261208180000_dev_content.sql`).
 * Pure, so the forms can use them.
 */

export type AlbumType = Database["public"]["Enums"]["album_type"];

export const ALBUM_TYPES = [
  "studio",
  "ep",
  "single",
  "compilation",
  "live",
] as const satisfies AlbumType[];

export const ALBUM_TYPE_LABELS: Record<AlbumType, string> = {
  studio: "Studio album",
  ep: "EP",
  single: "Single",
  compilation: "Compilation",
  live: "Live album",
};

export const ALBUM_TITLE_MAX = 100;
export const SONG_TITLE_MAX = 150;
export const YEAR_MIN = 1999;
export const YEAR_MAX = 2100;
export const DURATION_MIN_MS = 1000;
export const DURATION_MAX_MS = 2 * 60 * 60 * 1000;

/** Covers must come from Spotify's image CDN: the only image host `next.config.ts` allows. */
export const COVER_URL_PATTERN = /^https:\/\/i\.scdn\.co\/image\/[A-Za-z0-9]{1,100}$/;

export type DevAlbum = {
  id: number;
  slug: string;
  title: string;
  albumType: AlbumType;
  releaseYear: number;
  /** "YYYY-MM-DD" or null; drives the anniversaries on the home and songs pages (#47). */
  releaseDate: string | null;
  coverUrl: string | null;
  spotifyUri: string | null;
  panelEditedAt: string | null;
  songCount: number;
};

export type DevSong = {
  id: number;
  /** Fixed: share links use it (`/songs?song=<slug>`, #45). */
  slug: string;
  title: string;
  discNumber: number;
  trackNumber: number;
  durationMs: number;
  releaseYear: number;
  spotifyUri: string | null;
  panelEditedAt: string | null;
  backstory: string | null;
};

export type AlbumDraft = {
  title: string;
  albumType: AlbumType;
  releaseYear: string;
  /** "YYYY-MM-DD" (a date input's value) or empty = no date (#47). */
  releaseDate: string;
  coverUrl: string;
};

export type AlbumField = keyof AlbumDraft;

/** Form order of the release fields: the first one with an error gets focus. */
export const ALBUM_FIELDS = [
  "title",
  "albumType",
  "releaseYear",
  "releaseDate",
  "coverUrl",
] as const satisfies AlbumField[];

export type SongDraft = {
  title: string;
  discNumber: string;
  trackNumber: string;
  /** "m:ss". */
  duration: string;
  releaseYear: string;
  /** Plain text, a blank line starts a new paragraph; empty = no backstory (#45). */
  backstory: string;
};

function length(text: string): number {
  return [...text].length;
}

function wholeNumber(text: string): number | null {
  return /^\d{1,7}$/.test(text.trim()) ? Number(text.trim()) : null;
}

export function albumDraftErrors(draft: AlbumDraft): Partial<Record<AlbumField, string>> {
  const errors: Partial<Record<AlbumField, string>> = {};
  const title = normalizeContentText(draft.title);
  if (!title) errors.title = "Give the release a title.";
  else if (length(title) > ALBUM_TITLE_MAX) {
    errors.title = `Keep it under ${ALBUM_TITLE_MAX} characters.`;
  }
  if (!ALBUM_TYPES.includes(draft.albumType)) errors.albumType = "Pick a type.";
  const year = wholeNumber(draft.releaseYear);
  if (year === null || year < YEAR_MIN || year > YEAR_MAX) {
    errors.releaseYear = `Use a year between ${YEAR_MIN} and ${YEAR_MAX}.`;
  }
  const date = draft.releaseDate.trim();
  if (date && !parseIsoDay(date)) {
    errors.releaseDate = "Pick a real date, or leave it empty.";
  } else if (date && year !== null && Number(date.slice(0, 4)) !== year) {
    errors.releaseDate = `The date has to be in ${year}, the release year.`;
  }
  const cover = draft.coverUrl.trim();
  if (cover && !COVER_URL_PATTERN.test(cover)) {
    errors.coverUrl = "Use a Spotify cover link (https://i.scdn.co/image/…), or leave it empty.";
  }
  return errors;
}

/** "4:05" -> 245,000 ms; also accepts "245" (seconds). Null when it can't be read. */
export function parseDuration(text: string): number | null {
  const value = text.trim();
  const clock = /^(\d{1,3}):([0-5]\d)$/.exec(value);
  if (clock) return (Number(clock[1]) * 60 + Number(clock[2])) * 1000;
  const seconds = wholeNumber(value);
  return seconds === null ? null : seconds * 1000;
}

/** 245,400 ms -> "4:05" (rounded to the second). */
export function formatDurationInput(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export type SongField =
  "title" | "discNumber" | "trackNumber" | "duration" | "releaseYear" | "backstory";

/** Song form fields in screen order (first error gets focus). */
export const SONG_FIELDS = [
  "title",
  "discNumber",
  "trackNumber",
  "duration",
  "releaseYear",
  "backstory",
] as const satisfies SongField[];

export function songDraftErrors(draft: SongDraft): Partial<Record<SongField, string>> {
  const errors: Partial<Record<SongField, string>> = {};
  const title = normalizeContentText(draft.title);
  if (!title) errors.title = "Give the song a title.";
  else if (length(title) > SONG_TITLE_MAX)
    errors.title = `Keep it under ${SONG_TITLE_MAX} characters.`;
  const disc = wholeNumber(draft.discNumber);
  if (disc === null || disc < 1 || disc > 20) errors.discNumber = "Use a disc from 1 to 20.";
  const track = wholeNumber(draft.trackNumber);
  if (track === null || track < 1 || track > 999) errors.trackNumber = "Use a track from 1 to 999.";
  const duration = parseDuration(draft.duration);
  if (duration === null || duration < DURATION_MIN_MS || duration > DURATION_MAX_MS) {
    errors.duration = "Write the length as minutes:seconds, like 4:05.";
  }
  const year = wholeNumber(draft.releaseYear);
  if (year === null || year < YEAR_MIN || year > YEAR_MAX) {
    errors.releaseYear = `Use a year between ${YEAR_MIN} and ${YEAR_MAX}.`;
  }
  const backstory = backstoryError(draft.backstory);
  if (backstory) errors.backstory = backstory;
  return errors;
}

export function toSongDraft(song: DevSong): SongDraft {
  return {
    title: song.title,
    discNumber: String(song.discNumber),
    trackNumber: String(song.trackNumber),
    duration: formatDurationInput(song.durationMs),
    releaseYear: String(song.releaseYear),
    backstory: song.backstory ?? "",
  };
}

export function toAlbumDraft(album: DevAlbum): AlbumDraft {
  return {
    title: album.title,
    albumType: album.albumType,
    releaseYear: String(album.releaseYear),
    releaseDate: album.releaseDate ?? "",
    coverUrl: album.coverUrl ?? "",
  };
}

/** Slug of a new release, from its title (the songs page filters on it: `?album=<slug>`). */
export function albumSlug(title: string): string {
  return slugify(title, 80);
}

export function albumSlugError(slug: string, taken: readonly string[]): string | null {
  if (!slug) return "Give the release a slug.";
  if (!SLUG_PATTERN.test(slug) || length(slug) > 80) {
    return "Use lowercase letters, numbers and single hyphens.";
  }
  if (taken.includes(slug)) return "Another release already uses this slug.";
  return null;
}

// Spotify import -----------------------------------------------------------------------------

/** A Spotify album link, URI or bare id -> the 22-character id, or null. */
export function spotifyAlbumId(input: string): string | null {
  const value = input.trim();
  const match =
    /^spotify:album:([A-Za-z0-9]{22})$/.exec(value) ??
    /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?album\/([A-Za-z0-9]{22})(?:[/?#].*)?$/i.exec(
      value,
    ) ??
    /^([A-Za-z0-9]{22})$/.exec(value);
  return match ? match[1] : null;
}

/** What the server read from Spotify, shown for review before it's added. */
export type SpotifyReleasePreview = {
  spotifyUri: string;
  title: string;
  albumType: AlbumType;
  releaseYear: number;
  coverUrl: string | null;
  /** Suggested slug (free, i.e. not used by another release yet). */
  slug: string;
  tracks: SpotifyTrackPreview[];
};

export type SpotifyTrackPreview = {
  spotifyUri: string;
  /** Spotify's name with "- Remastered" etc. dropped. */
  title: string;
  spotifyTitle: string;
  discNumber: number;
  trackNumber: number;
  durationMs: number;
  /** Live versions aren't part of the discography (#8); unchecked by default. */
  live: boolean;
  /** Not by Avenged Sevenfold (another artist's release). */
  otherArtist: boolean;
  /** Title of the release in our discography that already has this Spotify track, if any. */
  alreadyOn: string | null;
};

/** "Bat Country - Remastered 2020" -> "Bat Country". Same rule as the discography fetch script. */
export function cleanTrackTitle(name: string): string {
  return name
    .replace(/\s+-\s+(\d{4}\s+)?remaster(ed)?(\s+\d{4})?(\s+version)?$/i, "")
    .replace(/\s+\((\d{4}\s+)?remaster(ed)?(\s+\d{4})?(\s+version)?\)$/i, "")
    .trim();
}

export function isLiveTrack(name: string): boolean {
  return /(\(|\[|\s-\s)\s*live\b/i.test(name);
}

/** Tracks that are picked by default: studio versions not in the discography yet. */
export function defaultTrackSelection(tracks: readonly SpotifyTrackPreview[]): string[] {
  return tracks.filter((t) => !t.live && !t.otherArtist && !t.alreadyOn).map((t) => t.spotifyUri);
}
