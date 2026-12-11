import Link from "@/components/link";
import { notFound } from "next/navigation";

import { AlertIcon, ArrowLeftIcon, ExternalLinkIcon, SongsIcon } from "@/components/icons";
import { AlbumCover } from "@/components/songs/album-cover";
import { Badge, buttonClasses, Card, EmptyState } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import { getDevAlbum, listDevAlbums } from "@/lib/dev/content";
import { ALBUM_TYPE_LABELS } from "@/lib/dev/discography";
import { formatDevDate } from "@/lib/dev/format";
import { ANNIVERSARY_TYPES, formatReleaseDate } from "@/lib/dates-that-matter";

import { DevAddRelease } from "./dev-add-release";
import { DevAlbumForm, DevSongList } from "./dev-album-forms";
import { DevSection } from "./dev-section";

/*
 * Discography pages of the dev panel (#35, owner + devs; mods get a 404): every release plus
 * "Add a release" at `/dev/discography`, one release with its songs at `/dev/discography/<id>`.
 * Render inside the panel gate.
 */

function LoadError() {
  return (
    <EmptyState
      icon={<AlertIcon />}
      title="Couldn't load the discography"
      description="Something went wrong on our side. Try again in a moment."
    />
  );
}

export async function DevDiscography() {
  await requireDev();
  const albums = await listDevAlbums();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-foreground flex items-center gap-2">
          <SongsIcon className="text-gold-400 size-5" />
          Discography
        </h2>
        <p className="text-muted max-w-2xl text-sm">
          Releases and songs on the songs page, in the quiz and in listening stats. Changes show on
          the site right away.
        </p>
      </div>

      <DevSection
        id="add-release"
        title="Add a release"
        description="Load a new album, EP or single from Spotify, check it and add it. Songs keep their Spotify link, so uploaded and ListenBrainz plays of them are counted."
      >
        <DevAddRelease takenSlugs={albums?.map((a) => a.slug) ?? []} />
      </DevSection>

      <section aria-labelledby="releases-heading" className="flex flex-col gap-4">
        <h2 id="releases-heading" className="text-h3 text-foreground">
          Releases
        </h2>
        {albums ? (
          <Card>
            <ul aria-label="Releases" className="divide-border divide-y">
              {albums.map((album) => (
                <li key={album.id} className="flex items-center gap-4 px-4 py-3 sm:px-6">
                  <AlbumCover
                    src={album.coverUrl}
                    album={album.title}
                    sizes="48px"
                    className="size-12 shrink-0"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      href={`/dev/discography/${album.id}`}
                      className="text-foreground hover:text-gold-300 font-medium transition-colors"
                    >
                      {album.title}
                    </Link>
                    <span className="text-muted text-sm">
                      {ALBUM_TYPE_LABELS[album.albumType]} ·{" "}
                      {album.releaseDate ? formatReleaseDate(album.releaseDate) : album.releaseYear}{" "}
                      · {album.songCount} {album.songCount === 1 ? "song" : "songs"}
                    </span>
                  </div>
                  {!album.releaseDate &&
                    (ANNIVERSARY_TYPES as readonly string[]).includes(album.albumType) && (
                      <Badge>No date</Badge>
                    )}
                  {album.panelEditedAt && <Badge variant="gold">Panel</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <LoadError />
        )}
      </section>
    </div>
  );
}

export async function DevRelease({ albumId }: { albumId: number }) {
  await requireDev();
  const result = await getDevAlbum(albumId);
  if (result.status === "not-found") notFound();

  const back = (
    <Link
      href="/dev/discography"
      className={buttonClasses({ variant: "ghost", size: "sm", className: "self-start" })}
    >
      <ArrowLeftIcon className="size-4 shrink-0" aria-hidden="true" />
      All releases
    </Link>
  );
  if (result.status === "error") {
    return (
      <div className="flex flex-col gap-6">
        {back}
        <LoadError />
      </div>
    );
  }

  const { album, songs } = result;
  const spotifyId = album.spotifyUri?.replace("spotify:album:", "");

  return (
    <div className="flex flex-col gap-8">
      {back}
      <div className="flex flex-col gap-3">
        <h2 className="text-h3 text-foreground">{album.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-subtle font-mono text-xs break-all">{album.slug}</span>
          {album.panelEditedAt ? (
            <Badge variant="gold">Changed in the panel {formatDevDate(album.panelEditedAt)}</Badge>
          ) : (
            <Badge variant="outline">From the seed file</Badge>
          )}
          {spotifyId && (
            <a
              href={`https://open.spotify.com/album/${spotifyId}`}
              target="_blank"
              rel="noreferrer"
              className="text-gold-300 hover:text-gold-200 inline-flex items-center gap-1 text-sm underline underline-offset-4"
            >
              On Spotify
              <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>

      <DevSection id="release-details" title="Release">
        <DevAlbumForm key={album.panelEditedAt ?? "seed"} album={album} />
      </DevSection>

      <DevSection
        id="songs"
        title={`Songs (${songs.length})`}
        description="Fix a title, track number or length. A changed song (or release) is kept as it is when db:seed runs again."
      >
        {songs.length ? (
          <DevSongList songs={songs} />
        ) : (
          <p className="text-muted text-sm">This release has no songs.</p>
        )}
      </DevSection>
    </div>
  );
}
