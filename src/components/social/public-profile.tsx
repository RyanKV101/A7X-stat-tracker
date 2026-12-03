import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AlertIcon, EditIcon, LockIcon } from "@/components/icons";
import { ProfileHeader } from "@/components/profile/profile-header";
import { Badge, buttonClasses, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getProfileByUsername, type MyProfile } from "@/lib/profile/profile";
import { getFollowState } from "@/lib/social/follows";

import { FollowButton } from "./follow-button";
import { FollowCounts, FollowCountsSkeleton } from "./follow-counts";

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
 * A fan's public profile (#29, grows in #30): header with follower counts and a Follow button.
 * Listening and quiz stats stay private until #30 / #32 add them with privacy settings.
 * Render inside <Suspense> (reads cookies).
 */
export async function PublicProfile({ username }: { username: string }) {
  const profile = await loadPublicProfile(username);
  if (profile === "error") return <PublicProfileError />;

  const viewer = await getCurrentUser();
  const isOwn = viewer?.id === profile.id;

  return (
    <>
      <ProfileHeader
        profile={profile}
        headingLevel="h1"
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
      <EmptyState
        icon={<LockIcon />}
        title="Stats coming soon"
        description="Listening and quiz stats on fan profiles arrive together with privacy settings, so everyone decides what they share."
      />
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
