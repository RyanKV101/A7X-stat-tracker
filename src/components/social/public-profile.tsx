import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AlertIcon, EditIcon } from "@/components/icons";
import { ProfileHeader } from "@/components/profile/profile-header";
import {
  ProfileListenerTitle,
  ProfileListenerTitleSkeleton,
} from "@/components/profile/profile-listener-title";
import { QuizStatsSection, QuizStatsSkeleton } from "@/components/quiz/quiz-stats";
import { Badge, buttonClasses, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getProfileByUsername, type MyProfile } from "@/lib/profile/profile";
import { getFollowState } from "@/lib/social/follows";

import { FollowButton } from "./follow-button";
import { FollowCounts, FollowCountsSkeleton } from "./follow-counts";
import {
  PUBLIC_LISTENING_ID,
  PublicListeningStats,
  PublicListeningStatsSkeleton,
} from "./public-listening-stats";

/**
 * Looks up `/u/<username>` (#29): unknown names are a 404, other casing redirects to the real
 * one (citext match), a failed query shows an error. `path` is what comes after the username
 * ("" or "/followers" …) so redirects keep the sub page. Never redirects on a DB error.
 */
export async function loadPublicProfile(username: string, path = ""): Promise<MyProfile | "error"> {
  const result = await getProfileByUsername(username);
  if (result.status === "not-found") notFound();
  if (result.status === "error") return "error";
  if (result.profile.username !== username) redirect(`/u/${result.profile.username}${path}`);
  return result.profile;
}

export function PublicProfileError() {
  return (
    <EmptyState
      as="h1"
      icon={<AlertIcon />}
      title="Couldn't load this profile"
      description="Something went wrong on our side. Please try again in a moment."
    />
  );
}

/**
 * A fan's public profile (#29): header with follower counts, lifetime listener title and a Follow
 * button, then (#30) their quiz stats and listening stats with the range filter. Stats are public
 * for everyone until #32 adds privacy settings. Your own `/u/<username>` shows the same as others
 * see. Render inside <Suspense> (reads cookies).
 */
export async function PublicProfile({ username }: { username: string }) {
  const profile = await loadPublicProfile(username);
  if (profile === "error") return <PublicProfileError />;

  const viewer = await getCurrentUser();
  const isOwn = viewer?.id === profile.id;
  const name = profile.nickname || profile.username;

  return (
    <>
      <ProfileHeader
        profile={profile}
        headingLevel="h1"
        listenerTitle={
          <Suspense fallback={<ProfileListenerTitleSkeleton />}>
            <ProfileListenerTitle
              userId={profile.id}
              ownerName={name}
              href={`#${PUBLIC_LISTENING_ID}`}
            />
          </Suspense>
        }
        follows={
          <Suspense fallback={<FollowCountsSkeleton />}>
            <FollowCounts username={profile.username} userId={profile.id} />
          </Suspense>
        }
        actions={
          isOwn ? (
            <Link href="/profile/edit" className={buttonClasses({ variant: "outline" })}>
              <EditIcon className="size-4" />
              Edit profile
            </Link>
          ) : viewer ? (
            <ViewerFollow viewerId={viewer.id} profile={profile} />
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/u/${profile.username}`)}`}
              className={buttonClasses()}
            >
              Log in to follow
            </Link>
          )
        }
      />
      {isOwn && (
        <p className="text-muted text-sm">
          This is how other fans see your profile.{" "}
          <Link
            href="/profile"
            className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
          >
            Back to your own profile page
          </Link>
        </p>
      )}
      <Suspense fallback={<QuizStatsSkeleton />}>
        <QuizStatsSection userId={profile.id} ownerName={name} />
      </Suspense>
      <Suspense fallback={<PublicListeningStatsSkeleton />}>
        <PublicListeningStats userId={profile.id} name={name} />
      </Suspense>
    </>
  );
}

async function ViewerFollow({ viewerId, profile }: { viewerId: string; profile: MyProfile }) {
  const state = await getFollowState(viewerId, profile.id);
  return (
    <div className="flex flex-wrap items-start gap-3">
      {state?.followsYou && (
        <Badge variant="gold" className="mt-2.5">
          Follows you
        </Badge>
      )}
      <FollowButton
        profileId={profile.id}
        username={profile.username}
        following={state?.following ?? false}
      />
    </div>
  );
}
