"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";

import { CheckIcon, SearchIcon } from "@/components/icons";
import { Button, EmptyState, Input, Select } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  albumsOf,
  applySongFilters,
  EMPTY_SONG_FILTERS,
  hasActiveSongFilters,
  parseSongFilters,
  SONG_SORTS,
  songFiltersToSearch,
  type SongFilters,
  type SongSort,
} from "@/lib/song-filters";
import type { SongListItem } from "@/lib/songs";
import { SONG_PARAM } from "@/lib/songs-paths";

import { SONG_GRID_CLASSES } from "./grid";
import { SongCard } from "./song-card";
import { SongDialog } from "./song-dialog";

const SORT_OPTIONS = SONG_SORTS.map(({ value, label }) => ({ value, label }));

/** The current URL with `?song=` set or removed; the filters stay. */
function urlWithSong(slug: string | null): string {
  const params = new URLSearchParams(window.location.search);
  if (slug) params.set(SONG_PARAM, slug);
  else params.delete(SONG_PARAM);
  // Keep the album list readable (`album=a,b`), like songFiltersToSearch.
  const query = params.toString().replace(/%2C/g, ",");
  return `${window.location.pathname}${query ? `?${query}` : ""}`;
}

/**
 * Song grid with search, album filter and sort. The URL is the source of truth
 * (so a view can be shared); filtering happens here on the full song list.
 */
export function SongBrowser({ songs }: { songs: SongListItem[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);

  const albums = useMemo(() => albumsOf(songs), [songs]);

  const filters = useMemo((): SongFilters => {
    const parsed = parseSongFilters(searchParams);
    // Unknown slugs are ignored; known ones are kept in discography order.
    const selected = albums
      .map((album) => album.slug)
      .filter((slug) => parsed.albums.includes(slug));
    return { ...parsed, albums: selected };
  }, [searchParams, albums]);

  const results = useMemo(() => applySongFilters(songs, filters), [songs, filters]);

  // The opened song (#45) lives in the URL too: `?song=<slug>` can be shared, Back closes it.
  const openSlug = searchParams.get(SONG_PARAM);
  const openSong = useMemo(
    () => (openSlug ? (songs.find((song) => song.slug === openSlug) ?? null) : null),
    [songs, openSlug],
  );
  // Whether this page pushed the history entry of the open song (then closing = going back).
  const pushedSong = useRef(false);

  useEffect(() => {
    if (!openSlug) pushedSong.current = false;
    // An unknown or removed song in the URL: drop it.
    else if (!openSong) window.history.replaceState(null, "", urlWithSong(null));
  }, [openSlug, openSong]);

  function openSongCard(song: SongListItem) {
    window.history.pushState(null, "", urlWithSong(song.slug));
    pushedSong.current = true;
  }

  function closeSong() {
    if (pushedSong.current) {
      pushedSong.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, "", urlWithSong(null));
    }
  }
  const isFiltered = hasActiveSongFilters(filters);

  // The search box is uncontrolled so typing never lags behind the URL.
  // Follow the URL when it changes from elsewhere ("Clear filters", the Songs
  // nav link), but not for an older value while newer keystrokes are pending.
  useEffect(() => {
    const input = searchRef.current;
    if (!input || input.value === filters.query) return;
    const current = parseSongFilters(new URLSearchParams(window.location.search));
    if (current.query === filters.query) input.value = filters.query;
  }, [filters.query]);

  /** Writes new filters to the URL. Next picks this up in useSearchParams. */
  function update(change: Partial<SongFilters>) {
    // Start from the real URL, it can be ahead of `filters` while typing.
    const current = parseSongFilters(new URLSearchParams(window.location.search));
    const next = { ...current, ...change };
    window.history.replaceState(null, "", `${pathname}${songFiltersToSearch(next)}`);
  }

  function toggleAlbum(slug: string, checked: boolean) {
    const selected = new Set(filters.albums);
    if (checked) selected.add(slug);
    else selected.delete(slug);
    update({ albums: albums.map((album) => album.slug).filter((s) => selected.has(s)) });
  }

  function clearFilters() {
    update(EMPTY_SONG_FILTERS);
    if (searchRef.current) searchRef.current.value = "";
  }

  const summary = isFiltered
    ? `Showing ${results.length} of ${songs.length} songs`
    : `${songs.length} songs across ${albums.length} releases`;

  return (
    <div className="flex flex-col gap-6">
      <form
        role="search"
        aria-label="Filter and sort songs"
        className="border-border bg-surface flex flex-col gap-5 rounded-lg border p-4 sm:p-5"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_15rem]">
          <Input
            ref={searchRef}
            id="song-search"
            type="search"
            label="Search by title"
            placeholder="e.g. Bat Country"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            enterKeyHint="search"
            defaultValue={filters.query}
            onChange={(event) => update({ query: event.target.value })}
          />
          <Select
            id="song-sort"
            label="Sort by"
            options={SORT_OPTIONS}
            value={filters.sort}
            onChange={(event) => update({ sort: event.target.value as SongSort })}
          />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-muted mb-2 text-sm font-medium">
            Albums
            <span className="text-subtle font-normal">
              {filters.albums.length > 0 ? ` (${filters.albums.length} selected)` : " (all)"}
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {albums.map((album) => (
              <label
                key={album.id}
                className={cn(
                  "group border-border-strong text-muted relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs select-none",
                  "ease-out-soft transition-[background-color,border-color,color] duration-200",
                  "hover:border-bone-400 hover:text-foreground",
                  "has-checked:border-gold-400 has-checked:bg-gold-900 has-checked:text-gold-300",
                  "has-focus-visible:outline-ring has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={filters.albums.includes(album.slug)}
                  onChange={(event) => toggleAlbum(album.slug, event.target.checked)}
                />
                <CheckIcon className="hidden size-3.5 group-has-checked:block" />
                {album.title}
              </label>
            ))}
          </div>
        </fieldset>
      </form>

      <section aria-labelledby="song-count" className="flex flex-col gap-4">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <p id="song-count" className="text-subtle text-sm" aria-live="polite">
            {summary}
          </p>
          {isFiltered && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        {results.length > 0 ? (
          <ul className={SONG_GRID_CLASSES}>
            {results.map((song) => (
              <li key={song.id}>
                <SongCard song={song} onOpen={openSongCard} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<SearchIcon />}
            title="No songs found"
            description="No song matches this search and album selection. Try another title or fewer filters."
            action={
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        )}
      </section>
      <SongDialog song={openSong} onClose={closeSong} />
    </div>
  );
}
