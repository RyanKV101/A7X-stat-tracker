import Link from "@/components/link";

import { AlertIcon, UsersIcon } from "@/components/icons";
import { buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import type { MyProfile } from "@/lib/profile/profile";
import { getFollowedIds, getFollowList, type FollowListKind } from "@/lib/social/follows";

import { FanRow } from "./fan-row";
import { FindFansLink } from "./fan-results";

const sinceFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Amsterdam",
});

/**
 * Someone's followers or who they follow (#29), 30 per page, newest first. A logged-in viewer
 * gets a Follow / Following button per fan (not on their own row). Render inside <Suspense>.
 */
export async function FollowList({
  profile,
  kind,
  page,
  viewerId,
}: {
  profile: MyProfile;
  kind: FollowListKind;
  page: number;
  viewerId: string | null;
}) {
  const list = await getFollowList(profile.id, kind, page);
  if (!list) {
    return (
      <EmptyState
        icon={<AlertIcon />}
        title="Couldn't load this list"
        description="Something went wrong on our side. Please try again in a moment."
      />
    );
  }

  const isOwn = viewerId === profile.id;
  if (list.total === 0) {
    return (
      <EmptyState
        icon={<UsersIcon />}
        title={kind === "followers" ? "No followers yet" : "Not following anyone yet"}
        description={emptyText(kind, isOwn, profile.username)}
        action={isOwn && kind === "following" ? <FindFansLink /> : undefined}
      />
    );
  }

  const followed = viewerId
    ? await getFollowedIds(
        viewerId,
        list.entries.map((entry) => entry.id),
      )
    : new Set<string>();
  const base = `/u/${profile.username}/${kind}`;

  return (
    <div className="flex flex-col gap-6">
      {list.entries.length === 0 ? (
        <EmptyState
          icon={<UsersIcon />}
          title="Nothing on this page"
          description="This list is shorter than that."
          action={
            <Link href={base} className={buttonClasses({ variant: "outline" })}>
              Back to the first page
            </Link>
          }
        />
      ) : (
        <Card>
          <ul className="divide-border divide-y">
            {list.entries.map((entry) => (
              <FanRow
                key={entry.id}
                profile={entry}
                viewerId={viewerId}
                following={followed.has(entry.id)}
                detail={`since ${sinceFormat.format(new Date(entry.since))}`}
              />
            ))}
          </ul>
        </Card>
      )}

      {list.pageCount > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Link
              href={page === 2 ? base : `${base}?page=${page - 1}`}
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          <p className="text-muted text-sm">
            Page {Math.min(page, list.pageCount)} of {list.pageCount}
          </p>
          {page < list.pageCount ? (
            <Link
              href={`${base}?page=${page + 1}`}
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}

function emptyText(kind: FollowListKind, isOwn: boolean, username: string): string {
  if (kind === "followers") {
    return isOwn
      ? "When other fans follow you, they show up here."
      : `Nobody follows @${username} yet. Be the first.`;
  }
  return isOwn
    ? "Find other fans and follow them to keep track of their stats."
    : `@${username} doesn't follow anyone yet.`;
}

export function FollowListSkeleton() {
  return (
    <Card aria-busy="true">
      <ul className="divide-border divide-y">
        {Array.from({ length: 5 }, (_, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
