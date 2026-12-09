import Link from "next/link";

import { ListenerTitleBadge } from "@/components/stats/listener-title";
import { Skeleton } from "@/components/ui";
import { getTitleOverride } from "@/lib/profile/title-override";
import { listenerTitle, specialListenerTitle } from "@/lib/stats/listener-title";
import { loadListenerTiers } from "@/lib/stats/listener-tiers";
import { loadLifetimeStats, loadListenerTitleMinutes } from "@/lib/stats/load-listening-stats";

/**
 * Lifetime listener title in the profile header (#26), linked to /stats where every range and
 * the progress to the next title show. Shares the lifetime query with the listening stats card.
 * Without data it says "Not earned yet"; a failed load shows a short note instead of a wrong title.
 * On someone else's profile (#30) pass `ownerName`: the badge then links to `href` (the listening
 * stats further down that page) instead of your /stats, and the title comes from
 * `loadListenerTitleMinutes`, so it still shows when their listening stats are hidden (#32).
 * A special title from the team (#34) replaces the earned one everywhere this badge shows. Names
 * and thresholds come from the database since #35.
 * Render inside <Suspense> (reads cookies).
 */
export async function ProfileListenerTitle({
  userId,
  ownerName,
  href = "/stats",
}: {
  userId: string;
  ownerName?: string;
  href?: string;
}) {
  const [special, tiers] = await Promise.all([getTitleOverride(userId), loadListenerTiers()]);
  if (special) {
    const title = specialListenerTitle(special.tier, special.label, tiers);
    const name = title.tier?.title ?? "";
    return (
      <Link
        href={href}
        className="rounded-xs"
        aria-label={
          ownerName
            ? `${name}, a special title ${ownerName} got from the A7X Stat Tracker team. See their listening stats`
            : `${name}, a special title you got from the A7X Stat Tracker team. See your stats`
        }
      >
        <ListenerTitleBadge title={title} />
      </Link>
    );
  }

  let msPlayed: number;
  try {
    msPlayed = ownerName
      ? (await loadListenerTitleMinutes(userId)) * 60_000
      : ((await loadLifetimeStats(userId))?.msPlayed ?? 0);
  } catch {
    return <span className="text-subtle text-sm">Couldn&apos;t load right now</span>;
  }
  const title = listenerTitle("lifetime", msPlayed, tiers);
  const label = ownerName
    ? title.tier
      ? `${title.tier.title}, ${ownerName}'s lifetime listener title. See their listening stats`
      : `${ownerName} hasn't earned a listener title yet. See their listening stats`
    : title.tier
      ? `${title.tier.title}, lifetime listener title. See your stats`
      : "Not earned yet. See how to earn a listener title on your stats page";

  return (
    <Link href={href} className="rounded-xs" aria-label={label}>
      <ListenerTitleBadge title={title} />
    </Link>
  );
}

export function ProfileListenerTitleSkeleton() {
  return <Skeleton className="h-7 w-44" />;
}
