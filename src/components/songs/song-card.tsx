import { ExternalLinkIcon } from "@/components/icons";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import type { SongListItem } from "@/lib/songs";
import { spotifyWebUrl } from "@/lib/spotify";

import { AlbumCover } from "./album-cover";

/** Matches SONG_GRID_CLASSES: 2 / 3 / 4 / 5 per row. */
const COVER_SIZES =
  "(min-width: 1280px) 220px, (min-width: 1024px) 23vw, (min-width: 640px) 30vw, 46vw";

type SongCardProps = {
  song: SongListItem;
  /** Opens the song with its backstory (#45). */
  onOpen: (song: SongListItem) => void;
};

/**
 * One song in the grid. The title is a button stretched over the whole card (so the Spotify link
 * can stay a separate link on top of it); it opens the song (#45). While a song is open its card
 * gets `data-lifted` from SongDialog, which hides it: the card "flew out" of the grid.
 */
export function SongCard({ song, onOpen }: SongCardProps) {
  // Spotify's developer terms: metadata and cover art link back to Spotify (#28).
  const spotifyUrl = spotifyWebUrl(song.spotifyUri);
  return (
    <Card
      data-song-card={song.slug}
      className={cn(
        "flex h-full flex-col gap-3 p-3",
        "ease-out-soft transition-[border-color] duration-200",
        "has-[button:hover]:border-border-strong",
        "has-[button:focus-visible]:outline-ring has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2",
        "data-lifted:opacity-0",
      )}
    >
      <AlbumCover src={song.album.coverUrl} album={song.album.title} sizes={COVER_SIZES} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 px-1 pb-1">
        <h2
          className="text-foreground line-clamp-2 text-sm leading-snug font-semibold sm:text-base"
          title={song.title}
        >
          <button
            type="button"
            data-song-open={song.slug}
            aria-haspopup="dialog"
            onClick={() => onOpen(song)}
            className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']"
          >
            {song.title}
          </button>
        </h2>
        <p className="text-muted line-clamp-2 text-xs sm:text-sm" title={song.album.title}>
          {song.album.title}
        </p>
        <p className="text-subtle mt-auto flex justify-between gap-2 pt-1 text-xs tabular-nums">
          <span>{song.album.releaseYear}</span>
          <span>
            <span className="sr-only">Duration </span>
            {formatDuration(song.durationMs)}
          </span>
        </p>
        {spotifyUrl && (
          <a
            href={spotifyUrl}
            target="_blank"
            rel="noreferrer"
            className="text-muted hover:text-gold-300 decoration-ink-500 relative z-10 inline-flex items-center gap-1 self-start pt-1 text-xs font-medium underline underline-offset-4 transition-colors"
          >
            <span aria-hidden="true">Spotify</span>
            <span className="sr-only">Open {song.title} on Spotify (opens in a new tab)</span>
            <ExternalLinkIcon className="size-3 shrink-0" />
          </a>
        )}
      </div>
    </Card>
  );
}
