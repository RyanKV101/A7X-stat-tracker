import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { ANNIVERSARY_TYPES, type DatedRelease } from "@/lib/dates-that-matter";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * The studio albums and EPs that have a full release date (#47), for the anniversary lines.
 * Cached like the songs (tag `songs`, which the dev panel clears after every release edit). Never
 * throws: an error inside a cached function fails the prerender of every page (#36); it returns
 * null instead, cached for a minute only.
 */
async function getDatedReleases(): Promise<DatedRelease[] | null> {
  "use cache";
  cacheTag("songs");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("albums")
    .select("slug, title, album_type, release_date")
    .in("album_type", [...ANNIVERSARY_TYPES])
    .not("release_date", "is", null);
  if (error) {
    cacheLife("minutes");
    return null;
  }
  cacheLife("hours");
  return data.flatMap((album) =>
    album.release_date
      ? [
          {
            slug: album.slug,
            title: album.title,
            albumType: album.album_type,
            releaseDate: album.release_date,
          },
        ]
      : [],
  );
}

/** The dated releases, or none when they can't be loaded (an anniversary is never worth an error page). */
export async function loadDatedReleases(): Promise<DatedRelease[]> {
  try {
    return (await getDatedReleases()) ?? [];
  } catch (error) {
    unstable_rethrow(error);
    return [];
  }
}
