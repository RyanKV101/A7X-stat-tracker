import { connection } from "next/server";

import { SongsIcon } from "@/components/icons";
import { EmptyState, Skeleton } from "@/components/ui";
import { getSongs } from "@/lib/songs";

import { SongCard } from "./song-card";

const GRID = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

/**
 * All songs as cards. Rendered at request time (so builds don't need the
 * database), with the song list itself cached on the server by getSongs().
 */
export async function SongGrid() {
  await connection();
  const songs = await getSongs();

  if (songs.length === 0) {
    return (
      <EmptyState
        icon={<SongsIcon />}
        title="No songs yet"
        description="The discography hasn't been added yet. Check back soon."
      />
    );
  }

  const albumCount = new Set(songs.map((song) => song.album.id)).size;

  return (
    <section aria-labelledby="song-count" className="flex flex-col gap-4">
      <p id="song-count" className="text-subtle text-sm">
        {songs.length} songs across {albumCount} releases
      </p>
      <ul className={GRID}>
        {songs.map((song) => (
          <li key={song.id}>
            <SongCard song={song} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Same layout as SongGrid, shown while it loads. */
export function SongGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-4" role="status">
      <span className="sr-only">Loading songs…</span>
      <Skeleton className="h-4 w-48" />
      <div className={GRID}>
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            className="border-border bg-surface flex flex-col gap-3 rounded-lg border p-3"
          >
            <Skeleton className="aspect-square w-full rounded-md" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
