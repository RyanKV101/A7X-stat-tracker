import { AlertIcon, ClockIcon } from "@/components/icons";
import { Card, EmptyState } from "@/components/ui";
import type { ListenBrainzStatus } from "@/lib/listenbrainz/connection";
import { createClient } from "@/lib/supabase/server";
import { formatStatsDate } from "@/lib/stats/export-request";
import type { ListeningCoverage } from "@/lib/stats/listening";
import {
  LISTENING_RANGES,
  type ListeningRange,
  type RangeStats,
} from "@/lib/stats/listening-stats";
import type { FunFacts } from "@/lib/stats/fun-facts";
import { loadFunFacts, loadListeningStats } from "@/lib/stats/load-listening-stats";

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
  let stats: Record<ListeningRange, RangeStats> | null = null;
  // Fun facts (#25) load next to the stats; when only they fail, the stats still show.
  let funFacts: Record<ListeningRange, FunFacts> | null = null;
  try {
    const supabase = await createClient();
    const [loaded, loadedFacts] = await Promise.all([
      loadListeningStats(supabase, userId, now),
      loadFunFacts(supabase, userId, now).catch((error: unknown) => {
        console.error(error);
        return null;
      }),
    ]);
    if (LISTENING_RANGES.every((range) => loaded[range])) {
      stats = loaded as Record<ListeningRange, RangeStats>;
    }
    if (loadedFacts && LISTENING_RANGES.every((range) => loadedFacts[range])) {
      funFacts = loadedFacts as Record<ListeningRange, FunFacts>;
    }
  } catch {
    stats = null;
  }

  if (!stats) {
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
      <ListeningStats stats={stats} funFacts={funFacts} dataUpTo={dataUpTo} />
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
          href="#spotify-data"
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          Upload a newer export
        </a>
        <a
          href="#listenbrainz-guide"
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          Connect ListenBrainz
        </a>
      </div>
    </Card>
  );
}
