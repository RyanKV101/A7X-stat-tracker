import {
  albumSlug,
  cleanTrackTitle,
  isLiveTrack,
  type AlbumType,
  type SpotifyReleasePreview,
} from "./discography";

/**
 * Reads one album from the Spotify Web API for the dev panel's "Add a release" (#35). Client
 * credentials (no user login), the same app and keys as `npm run discography:fetch`
 * (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET, optional SPOTIFY_MARKET). Server only: the secret
 * never reaches the browser.
 */

const API = "https://api.spotify.com/v1";
const TIMEOUT_MS = 10_000;
/** Avenged Sevenfold on Spotify (also in scripts/discography/releases.json). */
export const A7X_SPOTIFY_ARTIST_ID = "0nmQIMXWTXfhgOBdNzhGOs";

type SpotifyImage = { url: string; width: number | null; height: number | null };
type SpotifyTrack = {
  uri: string;
  name: string;
  disc_number: number;
  track_number: number;
  duration_ms: number;
  artists: { id: string; name: string }[];
};
type SpotifyAlbum = {
  uri: string;
  name: string;
  album_type: string;
  release_date: string;
  total_tracks: number;
  images: SpotifyImage[];
  artists: { id: string; name: string }[];
  tracks: { items: SpotifyTrack[]; next: string | null };
};

export type SpotifyReadResult =
  | { status: "ok"; album: SpotifyAlbum }
  | { status: "not-configured" | "not-found" | "unavailable" };

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getToken(): Promise<string | null> {
  const id = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

async function get<T>(url: string, token: string): Promise<{ status: number; body: T | null }> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return { status: res.status, body: null };
  return { status: res.status, body: (await res.json()) as T };
}

/** The album with all its tracks (follows the tracks' `next` pages). */
export async function readSpotifyAlbum(albumId: string): Promise<SpotifyReadResult> {
  try {
    const token = await getToken();
    if (!token) return { status: "not-configured" };
    const market = process.env.SPOTIFY_MARKET || "NL";
    const first = await get<SpotifyAlbum>(`${API}/albums/${albumId}?market=${market}`, token);
    if (first.status === 404 || first.status === 400) return { status: "not-found" };
    if (!first.body) return { status: "unavailable" };

    const album = first.body;
    const items = [...album.tracks.items];
    let next = album.tracks.next;
    for (let page = 0; next && page < 10; page++) {
      const more = await get<{ items: SpotifyTrack[]; next: string | null }>(next, token);
      if (!more.body) return { status: "unavailable" };
      items.push(...more.body.items);
      next = more.body.next;
    }
    return { status: "ok", album: { ...album, tracks: { items, next: null } } };
  } catch {
    return { status: "unavailable" };
  }
}

/** Spotify calls EPs "single"; more than 3 tracks is an EP. */
function albumTypeOf(album: SpotifyAlbum): AlbumType {
  if (album.album_type === "compilation") return "compilation";
  if (album.album_type === "single") return album.total_tracks > 3 ? "ep" : "single";
  return "studio";
}

function largestImage(images: SpotifyImage[]): string | null {
  const sorted = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  const url = sorted[0]?.url ?? null;
  return url && /^https:\/\/i\.scdn\.co\/image\/[A-Za-z0-9]+$/.test(url) ? url : null;
}

/**
 * Turns the Spotify album into the panel's preview. `existingSongs` maps Spotify track URIs that
 * are already in the discography to their release's title; `takenSlugs` are the slugs in use.
 */
export function toReleasePreview(
  album: SpotifyAlbum,
  existingSongs: ReadonlyMap<string, string>,
  takenSlugs: readonly string[],
): SpotifyReleasePreview {
  const year = Number(album.release_date.slice(0, 4));
  let slug = albumSlug(album.name) || "release";
  for (let n = 2; takenSlugs.includes(slug); n++) slug = `${albumSlug(album.name)}-${n}`;

  return {
    spotifyUri: album.uri,
    title: album.name,
    albumType: albumTypeOf(album),
    releaseYear: Number.isInteger(year) ? year : new Date().getFullYear(),
    coverUrl: largestImage(album.images),
    slug,
    tracks: album.tracks.items
      .filter((t) => /^spotify:track:[A-Za-z0-9]{22}$/.test(t.uri))
      .map((t) => ({
        spotifyUri: t.uri,
        title: cleanTrackTitle(t.name),
        spotifyTitle: t.name,
        discNumber: t.disc_number,
        trackNumber: t.track_number,
        durationMs: t.duration_ms,
        live: isLiveTrack(t.name),
        otherArtist: !t.artists.some((a) => a.id === A7X_SPOTIFY_ARTIST_ID),
        alreadyOn: existingSongs.get(t.uri) ?? null,
      })),
  };
}
