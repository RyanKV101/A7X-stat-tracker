import Link from "next/link";

import { ListenerTitleBadge } from "@/components/stats/listener-title";
import { Skeleton } from "@/components/ui";
import { listenerTitle } from "@/lib/stats/listener-title";
import { loadLifetimeStats } from "@/lib/stats/load-listening-stats";

/**
 * Lifetime listener title in the profile header (#26), linked to /stats where every range and
 * the progress to the next title show. Shares the lifetime query with the listening stats card.
 * Without data it says "Not earned yet"; a failed load shows a short note instead of a wrong title.
 * Render inside <Suspense> (reads cookies).
 */
export async function ProfileListenerTitle({ userId }: { userId: string }) {
  let msPlayed: number;
  try {
    msPlayed = (await loadLifetimeStats(userId))?.msPlayed ?? 0;
  } catch {
    return <span className="text-subtle text-sm">Couldn&apos;t load right now</span>;
  }
  const title = listenerTitle("lifetime", msPlayed);

  return (
    <Link
      href="/stats"
      className="rounded-xs"
      aria-label={
        title.tier
          ? `${title.tier.title}, lifetime listener title. See your stats`
          : "Not earned yet. See how to earn a listener title on your stats page"
      }
    >
      <ListenerTitleBadge title={title} />
    </Link>
  );
}

export function ProfileListenerTitleSkeleton() {
  return <Skeleton className="h-7 w-44" />;
}
