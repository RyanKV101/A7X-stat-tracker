import { AlertIcon, ClockIcon } from "@/components/icons";
import { Card, EmptyState } from "@/components/ui";
import type { ListenBrainzStatus } from "@/lib/listenbrainz/connection";
import { LISTENING_DATA_HREF } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { formatStatsDate } from "@/lib/stats/export-request";
import type { ListeningCoverage } from "@/lib/stats/listening";
import { loadListenerTiers } from "@/lib/stats/listener-tiers";
import { loadAllListeningStats } from "@/lib/stats/load-listening-stats";

import { ListeningSources } from "./listening-sources";
import { ListeningStats } from "./listening-stats";

/** After this many days without newer data, the Spotify file counts as getting old. */
export const SPOTIFY_DATA_STALE_DAYS = 30;

const DAY_MS = 86_400_000;

/**
 * The stats on the unlocked /stats page (#24): loads all four ranges (stats + fun facts, #25) and
 * hands them to the client component. Without ListenBrainz the numbers stop at the Spotify file's end, so when that
 * is more than 30 days ago a notice says "data up to <date>" with a nudge to upload a newer export
 * or connect ListenBrainz. Render after `connection()` (uses the current time).
 */
export async function ListeningStatsSection({
  userId,
  coverage,
  listenBrainz,
  now,
}: {
  userId: string;
  coverage: ListeningCoverage | null;
  listenBrainz: ListenBrainzStatus | null;
  now: Date;
}) {
  // Fun facts (#25) load next to the stats; when only they fail, the stats still show.
  const [loaded, tiers] = await Promise.all([
    loadAllListeningStats(await createClient(), userId, now),
    loadListenerTiers(),
  ]);

  if (!loaded) {
    return (
      <EmptyState
        icon={<AlertIcon />}
        title="Couldn't load your stats"
        description="We've got your listening data, but something went wrong while counting it. Please try again in a moment."
      />
    );
  }

  // Only the file decides how current the stats are when ListenBrainz isn't connected.
  const dataUpTo = !listenBrainz && coverage ? coverage.spotifyUntil : null;
  const stale =
    dataUpTo !== null &&
    now.getTime() - new Date(dataUpTo).getTime() > SPOTIFY_DATA_STALE_DAYS * DAY_MS;

  return (
    <div className="flex flex-col gap-5">
      {stale && dataUpTo && <StaleDataNotice dataUpTo={dataUpTo} />}
      <ListeningStats
        stats={loaded.stats}
        funFacts={loaded.funFacts}
        dataUpTo={dataUpTo}
        tiers={tiers}
      />
      <ListeningSources spotify={coverage !== null} listenBrainz={listenBrainz !== null} />
    </div>
  );
}

function StaleDataNotice({ dataUpTo }: { dataUpTo: string }) {
  return (
    <Card className="border-gold-700 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-10 shrink-0 items-center justify-center rounded-full border">
        <ClockIcon className="size-5" />
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <p className="text-foreground font-semibold">
          Data up to {formatStatsDate(new Date(dataUpTo))}
        </p>
        <p className="text-muted text-sm">
          Your stats stop where your Spotify file ends. Upload a newer export or connect
          ListenBrainz to keep them current.
        </p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium">
        <a
          href={`${LISTENING_DATA_HREF}#spotify-data`}
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          Upload a newer export
        </a>
        <a
          href={`${LISTENING_DATA_HREF}#listenbrainz-guide`}
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          Connect ListenBrainz
        </a>
      </div>
    </Card>
  );
}
