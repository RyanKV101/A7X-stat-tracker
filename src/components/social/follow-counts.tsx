import Link from "@/components/link";

import { Skeleton } from "@/components/ui";
import { getFollowCounts } from "@/lib/social/follows";

function count(value: number, one: string, many: string) {
  return (
    <>
      <span className="text-foreground font-semibold">{value.toLocaleString("en-US")}</span>{" "}
      {value === 1 ? one : many}
    </>
  );
}

const linkClasses =
  "text-muted hover:text-gold-300 rounded-xs text-sm underline-offset-4 transition-colors hover:underline";

/**
 * "12 followers · 3 following" in a profile header (#29), each linking to the list on the
 * public profile. Render inside <Suspense> (reads cookies).
 */
export async function FollowCounts({ username, userId }: { username: string; userId: string }) {
  const counts = await getFollowCounts(userId);
  if (!counts) {
    return <p className="text-subtle text-sm">Couldn&apos;t load followers right now</p>;
  }

  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1" aria-label="Follows">
      <li>
        <Link href={`/u/${username}/followers`} className={linkClasses}>
          {count(counts.followers, "follower", "followers")}
        </Link>
      </li>
      <li>
        <Link href={`/u/${username}/following`} className={linkClasses}>
          {count(counts.following, "following", "following")}
        </Link>
      </li>
    </ul>
  );
}

export function FollowCountsSkeleton() {
  return <Skeleton className="h-5 w-48" />;
}
