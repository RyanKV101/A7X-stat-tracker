import { Card } from "@/components/ui";
import type { StatsAccess } from "@/lib/stats/access";

import {
  ConnectListenBrainz,
  GuideSection,
  ListenBrainzSection,
  matchableSongs,
  UploadsPaused,
  UploadUnavailable,
} from "./data-source-parts";
import { ListenBrainzSteps } from "./listenbrainz-guide";
import { SpotifyDataStatus } from "./spotify-data";
import { SpotifyUpload } from "./spotify-upload";

/**
 * Where your listening data comes from (#41, moved here from the unlocked /stats page): "Your
 * ListenBrainz" (or the guide to connect it) and "Your Spotify data" with the upload. Shown on
 * Settings > Listening data, above deleting your listening data. Works with and without plays:
 * without any, the upload is the first one and "See my stats" opens /stats.
 * `uploadsOn` = the Spotify uploads site switch (#36).
 */
export async function ListeningDataSources({
  access,
  uploadsOn,
}: {
  access: StatsAccess;
  uploadsOn: boolean;
}) {
  const { spotifyImport, listenBrainz, coverage, hasData } = access;
  const songs = uploadsOn ? await matchableSongs() : null;
  const update = spotifyImport !== null || hasData;

  return (
    <div className="flex flex-col gap-8">
      {listenBrainz ? (
        <ListenBrainzSection status={listenBrainz} hasData={hasData} />
      ) : (
        <GuideSection
          id="listenbrainz-guide"
          title={hasData ? "Keep your stats updating with ListenBrainz" : "Connect ListenBrainz"}
          description="Connect ListenBrainz and new plays are added every day, so you don't have to upload a new Spotify file all the time."
        >
          <ListenBrainzSteps connect={<ConnectListenBrainz status={null} loggedIn />} />
        </GuideSection>
      )}
      <section
        id="spotify-data"
        aria-labelledby="spotify-data-heading"
        className="flex scroll-mt-24 flex-col gap-5"
      >
        <Card className="p-6 sm:p-8">
          <SpotifyDataStatus
            spotifyImport={spotifyImport}
            listenBrainzFrom={listenBrainz ? (coverage?.listenBrainzFrom ?? null) : null}
          />
        </Card>
        {!uploadsOn ? (
          <UploadsPaused />
        ) : songs ? (
          <SpotifyUpload
            songs={songs}
            variant={update ? "update" : "first"}
            previousEndDate={spotifyImport?.exportEndDate ?? null}
          />
        ) : (
          <UploadUnavailable />
        )}
      </section>
    </div>
  );
}
