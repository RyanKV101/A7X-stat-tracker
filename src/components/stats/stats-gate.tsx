import Link from "@/components/link";
import { connection } from "next/server";

import { AlertIcon, LockIcon, SettingsIcon } from "@/components/icons";
import { LegacyHashRedirect } from "@/components/settings/legacy-hash-redirect";
import { Badge, buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import { loadSiteSettings } from "@/lib/site-settings";
import { LISTENING_DATA_HREF, MOVED_STATS_HASHES } from "@/lib/settings";
import { siteUrl } from "@/lib/site-url";
import { getStatsAccess } from "@/lib/stats/access";
import { exportWait } from "@/lib/stats/export-request";

import {
  ConnectListenBrainz,
  GuideSection,
  ListenBrainzSection,
  matchableSongs,
  UploadsPaused,
  UploadUnavailable,
} from "./data-source-parts";
import { ExportWaiting } from "./export-waiting";
import { RequestExportForm } from "./export-request-forms";
import { ListenBrainzAutoSync } from "./listenbrainz-auto-sync";
import { ListeningStatsSection } from "./listening-stats-section";
import { ListenBrainzSteps } from "./listenbrainz-guide";
import { SpotifyExportSteps } from "./spotify-export-guide";
import { SpotifyUpload } from "./spotify-upload";
import { UnlockOptions } from "./unlock-options";

/**
 * What /stats shows (#19). The page stays locked until the user has at least one play:
 * - logged out: how unlocking works + log in / sign up
 * - no data, nothing requested: unlock screen with both options and their guides
 * - waiting for a Spotify export: waiting card first, guides below
 * Logged-in users without data also get the Spotify upload (#20) right below the options.
 * - has data: the listening stats per range (#24) and a link to Settings > Listening data, where
 *   "Your ListenBrainz" (#22) and "Your Spotify data" with the newer-export upload (#21) live
 *   since #41. ListenBrainz still syncs quietly when the page opens (`ListenBrainzAutoSync`), and
 *   old `/stats#listenbrainz`-style links are forwarded there.
 * While locked, a ListenBrainz connection shows its card (import progress, sync, disconnect) here.
 * Reads cookies, so render it inside <Suspense>.
 */
export async function StatsGate() {
  await connection();
  const [result, settings] = await Promise.all([getStatsAccess(), loadSiteSettings()]);
  // Spotify uploads can be switched off in the dev panel (#36).
  const uploadsOn = settings.spotifyUploadsEnabled;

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
    // Where the data comes from (ListenBrainz, Spotify file, uploads) lives in Settings >
    // Listening data since #41; this page is only about the stats.
    const { coverage, listenBrainz } = result.access;
    return (
      <div className="flex flex-col gap-12">
        <ListeningStatsSection
          userId={result.access.userId}
          coverage={coverage}
          listenBrainz={listenBrainz}
          now={new Date()}
        />
        <ManageListeningData />
        {listenBrainz && <ListenBrainzAutoSync status={listenBrainz} />}
        <LegacyHashRedirect targets={MOVED_STATS_HASHES} />
      </div>
    );
  }

  const loggedIn = result.status === "ok";
  const listenBrainz = loggedIn ? result.access.listenBrainz : null;
  const wait = loggedIn ? exportWait(result.access.exportRequestedAt, new Date()) : null;
  const songs = loggedIn && uploadsOn ? await matchableSongs() : null;

  return (
    <div className="flex flex-col gap-12">
      {wait ? (
        <ExportWaiting wait={wait} statsUrl={`${siteUrl}/stats`} />
      ) : (
        <LockedIntro loggedIn={loggedIn} />
      )}

      {listenBrainz && <ListenBrainzSection status={listenBrainz} hasData={false} />}

      <section aria-labelledby="unlock-options-heading" className="flex flex-col gap-5">
        <h2 id="unlock-options-heading" className="text-h3 text-foreground">
          {wait ? "Two ways to unlock" : "Choose how to unlock"}
        </h2>
        <UnlockOptions
          spotifyBadge={wait ? <Badge variant="gold">Requested</Badge> : undefined}
          canUpload={loggedIn}
          listenBrainzBadge={listenBrainz ? <Badge variant="gold">Connected</Badge> : undefined}
          listenBrainzAction={
            loggedIn && !listenBrainz ? (
              <a href="#listenbrainz-guide" className={buttonClasses({ size: "sm" })}>
                Connect ListenBrainz
              </a>
            ) : undefined
          }
        />
      </section>

      {loggedIn &&
        (!uploadsOn ? (
          <UploadsPaused />
        ) : songs ? (
          <SpotifyUpload songs={songs} />
        ) : (
          <UploadUnavailable />
        ))}

      {wait ? (
        <>
          <GuideSection
            id="listenbrainz-guide"
            title="While you wait: connect ListenBrainz"
            description="ListenBrainz starts counting right away, so nothing you play from now on gets lost."
          >
            <ListenBrainzSteps
              connect={<ConnectListenBrainz status={listenBrainz} loggedIn={loggedIn} />}
            />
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
          <GuideSection id="listenbrainz-guide" title="How to connect ListenBrainz">
            <ListenBrainzSteps
              connect={<ConnectListenBrainz status={listenBrainz} loggedIn={loggedIn} />}
            />
          </GuideSection>
        </>
      )}
    </div>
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
            ? "Add your listening data to unlock them: upload your Spotify history, connect ListenBrainz, or both. As soon as we find your first Avenged Sevenfold play, this page opens up."
            : "Log in or create an account, then add your listening data: upload your Spotify history, connect ListenBrainz, or both."}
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

/** Bottom of the unlocked page (#41): where the data sources moved to. */
function ManageListeningData() {
  return (
    <section
      aria-labelledby="manage-listening-data-heading"
      className="border-border flex flex-col gap-4 border-t pt-8 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <h2 id="manage-listening-data-heading" className="text-foreground font-semibold">
          Your listening data
        </h2>
        <p className="text-muted text-sm">
          Upload a newer Spotify export, connect or sync ListenBrainz, or delete your data.
        </p>
      </div>
      <Link
        href={LISTENING_DATA_HREF}
        className={buttonClasses({ variant: "outline", className: "shrink-0" })}
      >
        <SettingsIcon className="size-4" />
        Manage listening data
      </Link>
    </section>
  );
}
