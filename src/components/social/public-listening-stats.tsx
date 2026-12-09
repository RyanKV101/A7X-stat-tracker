import { connection } from "next/server";
import type { ReactNode } from "react";

import { AlertIcon, StatsIcon } from "@/components/icons";
import { ListeningSources, sourcesOfPrecision } from "@/components/stats/listening-sources";
import { ListeningStats } from "@/components/stats/listening-stats";
import { Card, EmptyState, Skeleton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { loadListenerTiers } from "@/lib/stats/listener-tiers";
import { loadAllListeningStats } from "@/lib/stats/load-listening-stats";

/** Anchor of the listening stats on a public profile; the listener title badge links here. */
export const PUBLIC_LISTENING_ID = "listening";

/**
 * Someone's listening stats on their public profile (#30): the same range tabs, title card, top
 * lists and fun facts as /stats, worded about them. Only rendered when their privacy setting lets
 * the visitor see them (#32; the DB functions check `can_view_stats` too). No "data up to" notice or upload
 * nudges: those are for the owner. Reads cookies and the current time, so render inside <Suspense>.
 */
export async function PublicListeningStats({ userId, name }: { userId: string; name: string }) {
  await connection();
  const [loaded, tiers] = await Promise.all([
    loadAllListeningStats(await createClient(), userId, new Date()),
    loadListenerTiers(),
  ]);

  if (!loaded) {
    return (
      <Wrapper>
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the listening stats"
          description="Something went wrong on our side. Please try again in a moment."
        />
      </Wrapper>
    );
  }

  const lifetime = loaded.stats.lifetime;
  if (lifetime.plays === 0 && lifetime.msPlayed === 0) {
    return (
      <Wrapper>
        <section aria-labelledby="listening-heading" className="flex flex-col gap-5">
          <h2 id="listening-heading" className="text-h3 text-foreground">
            Listening stats
          </h2>
          <EmptyState
            as="h3"
            icon={<StatsIcon />}
            title="No listening data yet"
            description={`${name} hasn't uploaded a Spotify history or connected ListenBrainz yet.`}
          />
        </section>
      </Wrapper>
    );
  }

  return (
    <Wrapper>
      <div className="flex flex-col gap-5">
        <ListeningStats
          stats={loaded.stats}
          funFacts={loaded.funFacts}
          dataUpTo={null}
          ownerName={name}
          tiers={tiers}
        />
        <ListeningSources {...sourcesOfPrecision(lifetime.precision)} own={false} />
      </div>
    </Wrapper>
  );
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <div id={PUBLIC_LISTENING_ID} className="scroll-mt-24">
      {children}
    </div>
  );
}

export function PublicListeningStatsSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status">
      <span className="sr-only">Loading listening stats…</span>
      <Skeleton className="h-7 w-44" />
      <Card className="flex flex-col gap-6 p-5 sm:p-8">
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </Card>
    </div>
  );
}
