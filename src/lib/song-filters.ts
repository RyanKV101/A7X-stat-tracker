import type { SongAlbum, SongListItem } from "@/lib/songs";

/**
 * Filter, search and sort state for the songs page, kept in the URL:
 * `/songs?q=bat&album=city-of-evil,nightmare&sort=title`.
 * Default values are left out of the URL.
 */

export const SONG_SORTS = [
  { value: "release", label: "Release: oldest first" },
  { value: "release-desc", label: "Release: newest first" },
  { value: "title", label: "Title: A to Z" },
  { value: "title-desc", label: "Title: Z to A" },
  { value: "duration-desc", label: "Duration: longest first" },
  { value: "duration", label: "Duration: shortest first" },
] as const;

export type SongSort = (typeof SONG_SORTS)[number]["value"];

export const DEFAULT_SONG_SORT: SongSort = "release";

export type SongFilters = {
  /** Free text, matched against the song title. */
  query: string;
  /** Album slugs. Empty means all albums. */
  albums: string[];
  sort: SongSort;
};

export const EMPTY_SONG_FILTERS: SongFilters = {
  query: "",
  albums: [],
  sort: DEFAULT_SONG_SORT,
};

const MAX_QUERY_LENGTH = 100;

type ParamsLike = { get(name: string): string | null };

function isSongSort(value: string | null): value is SongSort {
  return SONG_SORTS.some((option) => option.value === value);
}

/** Reads the filters from URL search params. Invalid values fall back to the defaults. */
export function parseSongFilters(params: ParamsLike): SongFilters {
  const query = (params.get("q") ?? "").slice(0, MAX_QUERY_LENGTH);
  const albums = [
    ...new Set(
      (params.get("album") ?? "")
        .split(",")
        .map((slug) => slug.trim())
        .filter(Boolean),
    ),
  ];
  const sort = params.get("sort");

  return { query, albums, sort: isSongSort(sort) ? sort : DEFAULT_SONG_SORT };
}

/** Filters -> "?q=...&album=a,b&sort=..." (or "" when everything is default). */
export function songFiltersToSearch({ query, albums, sort }: SongFilters): string {
  const parts: string[] = [];
  if (query.trim()) parts.push(`q=${encodeURIComponent(query)}`);
  // Commas stay readable: album slugs are only [a-z0-9-].
  if (albums.length > 0) parts.push(`album=${albums.map(encodeURIComponent).join(",")}`);
  if (sort !== DEFAULT_SONG_SORT) parts.push(`sort=${sort}`);
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

export function hasActiveSongFilters({ query, albums, sort }: SongFilters): boolean {
  return query.trim() !== "" || albums.length > 0 || sort !== DEFAULT_SONG_SORT;
}

/** Lowercase, no accents, no apostrophes, single spaces: "Don’t" -> "dont". */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Unique albums in the order they first appear (discography order for getSongs()). */
export function albumsOf(songs: SongListItem[]): SongAlbum[] {
  const seen = new Map<number, SongAlbum>();
  for (const song of songs) {
    if (!seen.has(song.album.id)) seen.set(song.album.id, song.album);
  }
  return [...seen.values()];
}

const titleCollator = new Intl.Collator("en", {
  sensitivity: "base",
  numeric: true,
  ignorePunctuation: true,
});

/**
 * Applies search, album filter and sort. `songs` must be in discography order
 * (as returned by getSongs()); ties in every sort keep that order.
 * Every word of the query has to appear in the title, so "seize day" finds "Seize the Day".
 */
export function applySongFilters(songs: SongListItem[], filters: SongFilters): SongListItem[] {
  const terms = normalizeSearchText(filters.query).split(" ").filter(Boolean);
  const albums = new Set(filters.albums);

  const matches = songs.filter((song) => {
    if (albums.size > 0 && !albums.has(song.album.slug)) return false;
    if (terms.length === 0) return true;
    const title = normalizeSearchText(song.title);
    return terms.every((term) => title.includes(term));
  });

  return sortSongs(matches, filters.sort);
}

function sortSongs(songs: SongListItem[], sort: SongSort): SongListItem[] {
  switch (sort) {
    case "release":
      return songs;
    case "release-desc": {
      // Newest album first, tracks inside an album stay in track order.
      const rank = new Map<number, number>();
      songs.forEach((song) => {
        if (!rank.has(song.album.id)) rank.set(song.album.id, rank.size);
      });
      return songs.toSorted((a, b) => rank.get(b.album.id)! - rank.get(a.album.id)!);
    }
    case "title":
      return songs.toSorted((a, b) => titleCollator.compare(a.title, b.title));
    case "title-desc":
      return songs.toSorted((a, b) => titleCollator.compare(b.title, a.title));
    case "duration":
      return songs.toSorted((a, b) => a.durationMs - b.durationMs);
    case "duration-desc":
      return songs.toSorted((a, b) => b.durationMs - a.durationMs);
  }
}
