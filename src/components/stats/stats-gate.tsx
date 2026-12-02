import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { AlertIcon, LockIcon, StatsIcon } from "@/components/icons";
import { Badge, buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import { siteUrl } from "@/lib/site-url";
import { type LastfmNotice, parseLastfmNotice } from "@/lib/lastfm/connect-cookie";
import type { LastfmStatus } from "@/lib/lastfm/connection";
import { getSongs } from "@/lib/songs";
import { getStatsAccess } from "@/lib/stats/access";
import { exportWait } from "@/lib/stats/export-request";
import type { MatchableSong } from "@/lib/stats/spotify-history";

import { ExportWaiting } from "./export-waiting";
import { RequestExportForm } from "./export-request-forms";
import { LastfmConnection, LASTFM_CONNECT_HREF } from "./lastfm-connection";
import { LastfmSteps } from "./lastfm-guide";
import { LastfmNoticeAlert } from "./lastfm-notice";
import { SpotifyDataStatus } from "./spotify-data";
import { SpotifyExportSteps } from "./spotify-export-guide";
import { SpotifyUpload } from "./spotify-upload";
import { UnlockOptions } from "./unlock-options";

/**
 * What /stats shows (#19). The page stays locked until the user has at least one play:
 * - logged out: how unlocking works + log in / sign up
 * - no data, nothing requested: unlock screen with both options and their guides
 * - waiting for a Spotify export: waiting card first, guides below
 * Logged-in users without data also get the Spotify upload (#20) right below the options.
 * - has data: the stats (placeholder until #24), "Your Last.fm" (#22) and "Your Spotify data"
 *   with a newer-export upload (#21)
 * A Last.fm connection shows its card (import progress, sync, disconnect) in both states;
 * `?lastfm=` = outcome of the connect flow (#22).
 * Reads cookies, so render it inside <Suspense>.
 */
export async function StatsGate({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [result, params] = await Promise.all([getStatsAccess(), searchParams]);
  const notice = parseLastfmNotice(params.lastfm);

  if (result.status === "error") {
    // Never send a logged-in user to /login on a failed query.
    return (
      <EmptyState
        icon={<AlertIcon />}
        title="Couldn't load your stats"
        description="Something went wrong on our side. Please try again in a moment."
      />
    );
  }

  if (result.status === "ok" && result.access.hasData) {
    const { spotifyImport, lastfm } = result.access;
    const songs = await matchableSongs();
    return (
      <div className="flex flex-col gap-12">
        <EmptyState
          icon={<StatsIcon />}
          title="Your stats are unlocked"
          description="We've got your listening data. Minutes, top songs and fun facts show up here soon."
        />
        <LastfmSection lastfm={lastfm} notice={notice} hasData>
          {!lastfm && (
            <GuideSection
              id="lastfm-guide"
              title="Keep your stats updating with Last.fm"
              description="Connect Last.fm and new plays are added every day, so you don't have to upload a new Spotify file all the time."
            >
              <LastfmSteps connect={<ConnectLastfm lastfm={null} loggedIn />} />
            </GuideSection>
          )}
        </LastfmSection>
        <section
          id="spotify-data"
          aria-labelledby="spotify-data-heading"
          className="flex scroll-mt-24 flex-col gap-5"
        >
          <Card className="p-6 sm:p-8">
            <SpotifyDataStatus spotifyImport={spotifyImport} />
          </Card>
          {songs ? (
            <SpotifyUpload
              songs={songs}
              variant="update"
              previousEndDate={spotifyImport?.exportEndDate ?? null}
            />
          ) : (
            <EmptyState
              icon={<AlertIcon />}
              title="Uploading isn't available right now"
              description="We couldn't load our song list. Please try again in a moment."
            />
          )}
        </section>
      </div>
    );
  }

  const loggedIn = result.status === "ok";
  const lastfm = loggedIn ? result.access.lastfm : null;
  const wait = loggedIn ? exportWait(result.access.exportRequestedAt, new Date()) : null;
  const songs = loggedIn ? await matchableSongs() : null;

  return (
    <div className="flex flex-col gap-12">
      {wait ? (
        <ExportWaiting wait={wait} statsUrl={`${siteUrl}/stats`} />
      ) : (
        <LockedIntro loggedIn={loggedIn} />
      )}

      {(lastfm || notice) && <LastfmSection lastfm={lastfm} notice={notice} hasData={false} />}

      <section aria-labelledby="unlock-options-heading" className="flex flex-col gap-5">
        <h2 id="unlock-options-heading" className="text-h3 text-foreground">
          {wait ? "Two ways to unlock" : "Choose how to unlock"}
        </h2>
        <UnlockOptions
          spotifyBadge={wait ? <Badge variant="gold">Requested</Badge> : undefined}
          canUpload={loggedIn}
          lastfmBadge={lastfm ? <Badge variant="gold">Connected</Badge> : undefined}
          lastfmAction={
            loggedIn && !lastfm ? (
              <a href={LASTFM_CONNECT_HREF} className={buttonClasses({ size: "sm" })}>
                Connect Last.fm
              </a>
            ) : undefined
          }
        />
      </section>

      {loggedIn &&
        (songs ? (
          <SpotifyUpload songs={songs} />
        ) : (
          <EmptyState
            icon={<AlertIcon />}
            title="Uploading isn't available right now"
            description="We couldn't load our song list. Please try again in a moment."
          />
        ))}

      {wait ? (
        <>
          <GuideSection
            id="lastfm-guide"
            title="While you wait: connect Last.fm"
            description="Last.fm starts counting right away, so nothing you play from now on gets lost."
          >
            <LastfmSteps connect={<ConnectLastfm lastfm={lastfm} loggedIn={loggedIn} />} />
          </GuideSection>
          <GuideSection id="spotify-guide" title="How to request your Spotify history">
            <details className="group">
              <summary className="text-gold-300 hover:text-gold-200 cursor-pointer text-sm font-medium underline underline-offset-4">
                Show the steps again
              </summary>
              <div className="pt-6">
                <SpotifyExportSteps />
              </div>
            </details>
          </GuideSection>
        </>
      ) : (
        <>
          <GuideSection
            id="spotify-guide"
            title="How to request your Spotify history"
            description="Takes two minutes to request. Then Spotify needs some time to prepare it."
          >
            <div className="flex flex-col gap-8">
              <SpotifyExportSteps />
              <div className="border-border flex flex-col gap-3 border-t pt-6">
                <p className="text-foreground font-medium">Requested it?</p>
                {loggedIn ? (
                  <>
                    <p className="text-muted text-sm">
                      Let us know and we&apos;ll keep track of the wait for you, with a reminder to
                      come back when the file is there.
                    </p>
                    <RequestExportForm />
                  </>
                ) : (
                  <>
                    <p className="text-muted text-sm">
                      Log in and we&apos;ll keep track of the wait for you, with a reminder to come
                      back when the file is there.
                    </p>
                    <div>
                      <Link href="/login?next=/stats" className={buttonClasses()}>
                        Log in
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </GuideSection>
          <GuideSection id="lastfm-guide" title="How to connect Last.fm">
            <LastfmSteps connect={<ConnectLastfm lastfm={lastfm} loggedIn={loggedIn} />} />
          </GuideSection>
        </>
      )}
    </div>
  );
}

/** Our songs in the shape the upload matcher needs; null when they can't be loaded. */
async function matchableSongs(): Promise<MatchableSong[] | null> {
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

/**
 * Last.fm on /stats (#22): the connect-flow notice and, when connected, the "Your Last.fm" card.
 * `id="lastfm"` is where the callback lands. `children` = what to show when not connected.
 */
function LastfmSection({
  lastfm,
  notice,
  hasData,
  children,
}: {
  lastfm: LastfmStatus | null;
  notice: LastfmNotice | null;
  hasData: boolean;
  children?: ReactNode;
}) {
  return (
    <section
      id="lastfm"
      aria-labelledby={lastfm ? "lastfm-heading" : undefined}
      aria-label={lastfm ? undefined : "Last.fm"}
      className="flex scroll-mt-24 flex-col gap-5"
    >
      {notice && <LastfmNoticeAlert notice={notice} />}
      {lastfm ? <LastfmConnection status={lastfm} hasData={hasData} /> : children}
    </section>
  );
}

/** The last step of the Last.fm guide: connect, log in first, or already connected (#22). */
function ConnectLastfm({ lastfm, loggedIn }: { lastfm: LastfmStatus | null; loggedIn: boolean }) {
  if (!loggedIn) {
    return (
      <Link href="/login?next=/stats" className={buttonClasses({ variant: "outline", size: "sm" })}>
        Log in to connect
      </Link>
    );
  }
  if (lastfm) {
    return (
      <>
        <Badge variant="gold">Connected as {lastfm.username}</Badge>
        <a
          href="#lastfm"
          className="text-gold-300 hover:text-gold-200 text-sm font-medium underline underline-offset-4"
        >
          See your Last.fm
        </a>
      </>
    );
  }
  return (
    <a href={LASTFM_CONNECT_HREF} className={buttonClasses({ size: "sm" })}>
      Connect Last.fm
    </a>
  );
}

function LockedIntro({ loggedIn }: { loggedIn: boolean }) {
  return (
    <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
      <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-14 shrink-0 items-center justify-center rounded-full border">
        <LockIcon className="size-6" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <h2 className="text-h3 text-foreground">Your stats are locked</h2>
        <p className="text-muted text-sm">
          {loggedIn
            ? "Add your listening data to unlock them: upload your Spotify history, connect Last.fm, or both. As soon as we find your first Avenged Sevenfold play, this page opens up."
            : "Log in or create an account, then add your listening data: upload your Spotify history, connect Last.fm, or both."}
        </p>
      </div>
      {!loggedIn && (
        <div className="flex flex-wrap gap-3">
          <Link href="/login?next=/stats" className={buttonClasses()}>
            Log in
          </Link>
          <Link href="/signup" className={buttonClasses({ variant: "outline" })}>
            Create an account
          </Link>
        </div>
      )}
    </Card>
  );
}

function GuideSection({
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

export function StatsGateSkeleton() {
  return (
    <div className="flex flex-col gap-12" aria-busy="true">
      <Skeleton className="h-36 rounded-lg" />
      <div className="grid gap-5 md:grid-cols-2">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}
