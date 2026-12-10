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
  /** Fixed, readable id for share links: `/songs?song=<slug>` (#45). */
  slug: string;
  title: string;
  discNumber: number;
  trackNumber: number;
  durationMs: number;
  /** `spotify:track:...`, used to match uploaded Spotify plays (#20). */
  spotifyUri: string | null;
  album: SongAlbum;
  /** Written by Ryan in the dev panel (#45); paragraphs split by a blank line. */
  backstory: string | null;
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
      "id, slug, title, backstory, disc_number, track_number, duration_ms, spotify_uri, album:albums!inner(id, slug, title, release_year, cover_url)",
    );

  if (error) throw new Error(`Could not load songs: ${error.message}`);

  return data
    .map((song): SongListItem => ({
      id: song.id,
      slug: song.slug,
      title: song.title,
      backstory: song.backstory,
      discNumber: song.disc_number,
      trackNumber: song.track_number,
      durationMs: song.duration_ms,
      spotifyUri: song.spotify_uri,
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
