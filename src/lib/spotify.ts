const SPOTIFY_URI = /^spotify:(track|album|artist):([A-Za-z0-9]{22})$/;

/**
 * The open.spotify.com page for a `spotify:track|album|artist:<id>` URI, or null for anything
 * else. Spotify's developer terms ask for a link back to Spotify wherever its metadata or cover
 * art is shown (#28).
 */
export function spotifyWebUrl(uri: string | null | undefined): string | null {
  const match = uri ? SPOTIFY_URI.exec(uri) : null;
  return match ? `https://open.spotify.com/${match[1]}/${match[2]}` : null;
}
