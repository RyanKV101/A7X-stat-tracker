import { cacheLife, cacheTag } from "next/cache";

import { createPublicClient } from "@/lib/supabase/public";

export type SongAlbum = {
  id: number;
  slug: string;
  title: string;
  releaseYear: number;
  coverUrl: string | null;
};

export type SongListItem = {
  id: number;
  title: string;
  discNumber: number;
  trackNumber: number;
  durationMs: number;
  album: SongAlbum;
};

/**
 * Every song with its album, in discography order: by album release year,
 * then disc and track number.
 * Cached on the server for an hour (the discography only changes on a re-seed);
 * `revalidateTag("songs")` clears it.
 */
export async function getSongs(): Promise<SongListItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("songs");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("songs")
    .select(
      "id, title, disc_number, track_number, duration_ms, album:albums!inner(id, slug, title, release_year, cover_url)",
    );

  if (error) throw new Error(`Could not load songs: ${error.message}`);

  return data
    .map((song): SongListItem => ({
      id: song.id,
      title: song.title,
      discNumber: song.disc_number,
      trackNumber: song.track_number,
      durationMs: song.duration_ms,
      album: {
        id: song.album.id,
        slug: song.album.slug,
        title: song.album.title,
        releaseYear: song.album.release_year,
        coverUrl: song.album.cover_url,
      },
    }))
    .sort(
      (a, b) =>
        a.album.releaseYear - b.album.releaseYear ||
        a.album.id - b.album.id ||
        a.discNumber - b.discNumber ||
        a.trackNumber - b.trackNumber,
    );
}

/** 245000 -> "4:05" */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
