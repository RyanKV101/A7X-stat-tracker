import { Card } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import type { SongListItem } from "@/lib/songs";

import { AlbumCover } from "./album-cover";

/** Matches SONG_GRID_CLASSES: 2 / 3 / 4 / 5 per row. */
const COVER_SIZES =
  "(min-width: 1280px) 220px, (min-width: 1024px) 23vw, (min-width: 640px) 30vw, 46vw";

export function SongCard({ song }: { song: SongListItem }) {
  return (
    <Card className="flex h-full flex-col gap-3 p-3">
      <AlbumCover src={song.album.coverUrl} album={song.album.title} sizes={COVER_SIZES} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 px-1 pb-1">
        <h2
          className="text-foreground line-clamp-2 text-sm leading-snug font-semibold sm:text-base"
          title={song.title}
        >
          {song.title}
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
      </div>
    </Card>
  );
}
