import { connection } from "next/server";

import { SongsIcon } from "@/components/icons";
import { EmptyState, Skeleton } from "@/components/ui";
import { getSongs } from "@/lib/songs";

import { SONG_GRID_CLASSES } from "./grid";
import { SongBrowser } from "./song-browser";

/**
 * All songs as cards, with search, album filter and sort. Rendered at request
 * time (so builds don't need the database), with the song list itself cached
 * on the server by getSongs().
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

  return <SongBrowser songs={songs} />;
}

/** Same layout as SongGrid (filters + cards), shown while it loads. */
export function SongGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-6" role="status">
      <span className="sr-only">Loading songs…</span>
      <div className="border-border bg-surface flex flex-col gap-5 rounded-lg border p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="mb-2 h-4 w-24" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-28 rounded-full" />
            ))}
          </div>
        </div>
      </div>
      <Skeleton className="h-4 w-48" />
      <div className={SONG_GRID_CLASSES}>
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
