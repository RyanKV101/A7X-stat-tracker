/** Query parameter of an opened song on `/songs` (#45): `/songs?song=<slug>`. */
export const SONG_PARAM = "song";

/** Share link of a song: the songs page with that song opened. */
export function songHref(slug: string): string {
  return `/songs?${SONG_PARAM}=${encodeURIComponent(slug)}`;
}
