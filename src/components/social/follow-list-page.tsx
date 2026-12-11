import Link from "@/components/link";
import { Suspense } from "react";

import { ArrowLeftIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { cn } from "@/lib/cn";
import { getFollowCounts, type FollowListKind } from "@/lib/social/follows";

import { FollowList, FollowListSkeleton } from "./follow-list";
import { loadPublicProfile, PublicProfileError } from "./public-profile";

const TITLES: Record<FollowListKind, string> = { followers: "Followers", following: "Following" };

/**
 * `/u/<username>/followers` and `/following` (#29). Lists are public, like the follows table.
 * Render inside <Suspense> (reads cookies).
 */
export async function FollowListPage({
  username,
  kind,
  page,
}: {
  username: string;
  kind: FollowListKind;
  page: number;
}) {
  const profile = await loadPublicProfile(username, `/${kind}`);
  if (profile === "error") return <PublicProfileError />;

  const [viewer, counts] = await Promise.all([getCurrentUser(), getFollowCounts(profile.id)]);
  const name = profile.nickname || profile.username;

  return (
    <>
      <div className="flex flex-col gap-4">
        <Link
          href={`/u/${profile.username}`}
          className="text-muted hover:text-gold-300 inline-flex w-fit items-center gap-2 rounded-xs text-sm transition-colors"
        >
          <ArrowLeftIcon className="size-4" />
          Back to {name}
        </Link>
        <PageHeader eyebrow={`@${profile.username}`} title={TITLES[kind]} />
      </div>

      <nav aria-label="Follows" className="border-border flex gap-6 border-b">
        {(["followers", "following"] as const).map((tab) => (
          <Link
            key={tab}
            href={`/u/${profile.username}/${tab}`}
            aria-current={tab === kind ? "page" : undefined}
            className={cn(
              "font-display -mb-px border-b-2 px-1 pb-3 text-sm font-semibold tracking-wider uppercase transition-colors",
              tab === kind
                ? "border-gold-400 text-gold-300"
                : "text-muted hover:text-foreground border-transparent",
            )}
          >
            {TITLES[tab]}
            {counts && " "}
            {counts && (
              <span className="text-subtle ml-1 font-sans tracking-normal">
                {counts[tab].toLocaleString("en-US")}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <Suspense key={page} fallback={<FollowListSkeleton />}>
        <FollowList profile={profile} kind={kind} page={page} viewerId={viewer?.id ?? null} />
      </Suspense>
    </>
  );
}

export function FollowListPageSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-56" />
      </div>
      <Skeleton className="h-9 w-56" />
      <FollowListSkeleton />
    </>
  );
}
