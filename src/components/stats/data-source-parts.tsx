import Link from "@/components/link";
import type { ReactNode } from "react";

import { AlertIcon } from "@/components/icons";
import { Badge, buttonClasses, Card, EmptyState } from "@/components/ui";
import type { ListenBrainzStatus } from "@/lib/listenbrainz/connection";
import { getSongs } from "@/lib/songs";
import type { MatchableSong } from "@/lib/stats/spotify-history";

import { ListenBrainzConnectForm } from "./listenbrainz-connect-form";
import { ListenBrainzConnection } from "./listenbrainz-connection";

/**
 * Pieces shared by the locked /stats page (`StatsGate`) and Settings > Listening data
 * (`ListeningDataSources`, #41). Both pages use the same section ids (`#listenbrainz`,
 * `#listenbrainz-guide`, `#spotify-data`, `#spotify-upload`), so in-page links work on either.
 */

/** Our songs in the shape the upload matcher needs; null when they can't be loaded. */
export async function matchableSongs(): Promise<MatchableSong[] | null> {
  try {
    const songs = await getSongs();
    return songs.map((song) => ({
      id: song.id,
      title: song.title,
      spotifyUri: song.spotifyUri,
      albumTitle: song.album.title,
    }));
  } catch {
    return null;
  }
}

/** "Your ListenBrainz" card (#22). `id="listenbrainz"` = jump target for "See your ListenBrainz". */
export function ListenBrainzSection({
  status,
  hasData,
}: {
  status: ListenBrainzStatus;
  hasData: boolean;
}) {
  return (
    <section
      id="listenbrainz"
      aria-labelledby="listenbrainz-heading"
      className="flex scroll-mt-24 flex-col gap-5"
    >
      <ListenBrainzConnection status={status} hasData={hasData} />
    </section>
  );
}

/** The last step of the ListenBrainz guide: token form, log in first, or connected (#22). */
export function ConnectListenBrainz({
  status,
  loggedIn,
}: {
  status: ListenBrainzStatus | null;
  loggedIn: boolean;
}) {
  if (!loggedIn) {
    return (
      <Link href="/login?next=/stats" className={buttonClasses({ variant: "outline", size: "sm" })}>
        Log in to connect
      </Link>
    );
  }
  if (status) {
    return (
      <>
        <Badge variant="gold">Connected as {status.username}</Badge>
        <a
          href="#listenbrainz"
          className="text-gold-300 hover:text-gold-200 text-sm font-medium underline underline-offset-4"
        >
          See your ListenBrainz
        </a>
      </>
    );
  }
  return <ListenBrainzConnectForm />;
}

export function GuideSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24">
      <Card className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex flex-col gap-1.5">
          <h2 id={`${id}-heading`} className="text-h3 text-foreground">
            {title}
          </h2>
          {description && <p className="text-muted text-sm">{description}</p>}
        </div>
        {children}
      </Card>
    </section>
  );
}

/** Instead of the upload while Spotify uploads are switched off (#36). */
export function UploadsPaused() {
  return (
    <EmptyState
      icon={<AlertIcon />}
      title="Spotify uploads are paused"
      description="Uploading a Spotify file is switched off for now. Your saved plays stay, and ListenBrainz keeps syncing. Please check back later."
    />
  );
}

/** Instead of the upload when our song list couldn't be loaded. */
export function UploadUnavailable() {
  return (
    <EmptyState
      icon={<AlertIcon />}
      title="Uploading isn't available right now"
      description="We couldn't load our song list. Please try again in a moment."
    />
  );
}
