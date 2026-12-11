import Link from "@/components/link";
import type { ReactNode } from "react";

import { Avatar, Card, Skeleton } from "@/components/ui";
import type { MyProfile } from "@/lib/profile/profile";

import { ProfileBanner } from "./profile-banner";

/**
 * Top of a profile page (#17): banner, picture, nickname, @username, listener title and bio.
 * `listenerTitle` is a slot (#26): the page streams in the lifetime title inside <Suspense>, so the
 * header itself needs no stats. `editable` adds the "add a bio" nudge for the owner. Since #29 also
 * used by the public profile `/u/<username>` (without `editable`, name as the page's h1), with
 * slots for the follower counts and the follow button. Since #33 a `tags` slot for dev-given tags.
 */
export function ProfileHeader({
  profile,
  editable,
  listenerTitle,
  tags,
  follows,
  actions,
  headingLevel: Heading = "h2",
}: {
  profile: MyProfile;
  editable?: boolean;
  listenerTitle?: ReactNode;
  /** Tags devs gave this profile (#33), shown next to the listener title. */
  tags?: ReactNode;
  /** Follower / following counts under the @username (#29). */
  follows?: ReactNode;
  /** Buttons next to the name, e.g. Follow (#29). */
  actions?: ReactNode;
  headingLevel?: "h1" | "h2";
}) {
  const name = profile.nickname || profile.username;

  return (
    <section aria-labelledby="profile-name">
      <Card className="overflow-hidden">
        <ProfileBanner src={profile.bannerUrl} />
        <div className="flex flex-col gap-5 px-6 pb-6">
          {/* Only the picture overlaps the banner; the name sits below it, so long names wrap
              downwards instead of into the banner. */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
            <Avatar
              name={name}
              src={profile.avatarUrl}
              size="2xl"
              ring
              className="-mt-12 sm:-mt-16"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:pt-4">
              <Heading
                id="profile-name"
                className="font-display text-foreground text-2xl font-semibold break-words"
              >
                {name}
              </Heading>
              <p className="text-muted text-sm break-all">@{profile.username}</p>
              {follows && <div className="mt-1">{follows}</div>}
            </div>
            {actions && <div className="flex flex-wrap items-start gap-3 sm:pt-4">{actions}</div>}
          </div>

          {(listenerTitle || tags) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {listenerTitle && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-eyebrow text-subtle font-semibold uppercase">
                    Listener title
                  </span>
                  {listenerTitle}
                </div>
              )}
              {tags}
            </div>
          )}

          {profile.bio ? (
            <p className="text-foreground max-w-2xl text-sm leading-relaxed break-words whitespace-pre-line">
              {profile.bio}
            </p>
          ) : (
            editable && (
              <p className="text-subtle text-sm">
                No bio yet.{" "}
                <Link
                  href="/profile/edit"
                  className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
                >
                  Add a few words about you as a fan
                </Link>
              </p>
            )
          )}
        </div>
      </Card>
    </section>
  );
}

export function ProfileHeaderSkeleton() {
  return (
    <Card className="overflow-hidden" aria-busy="true">
      <Skeleton className="aspect-[3/1] w-full rounded-none" />
      <div className="flex flex-col gap-5 px-6 pb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
          <Skeleton className="-mt-12 size-28 rounded-full sm:-mt-16 sm:size-32" />
          <div className="flex flex-col gap-2 sm:pt-4">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-12 w-full max-w-2xl" />
      </div>
    </Card>
  );
}
