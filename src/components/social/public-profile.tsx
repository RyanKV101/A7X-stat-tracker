import Link from "@/components/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import {
  AchievementsSection,
  AchievementsSkeleton,
} from "@/components/achievements/achievements-section";
import { AlertIcon, EditIcon } from "@/components/icons";
import { ProfileHeader } from "@/components/profile/profile-header";
import {
  ProfileListenerTitle,
  ProfileListenerTitleSkeleton,
} from "@/components/profile/profile-listener-title";
import { ProfileTags } from "@/components/profile/profile-tags-slot";
import { QuizStatsSection, QuizStatsSkeleton } from "@/components/quiz/quiz-stats";
import { Badge, buttonClasses, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getProfileByUsername, type MyProfile } from "@/lib/profile/profile";
import { audienceText, type StatsKind, visibleToOthers } from "@/lib/profile/stats-visibility";
import { PROFILE_SETTINGS_HREF, type PreviewAudience, settingsHref } from "@/lib/settings";
import { getFollowState } from "@/lib/social/follows";
import { getStatsViewAccess } from "@/lib/social/stats-access";

import { FollowButton } from "./follow-button";
import { FollowCounts, FollowCountsSkeleton } from "./follow-counts";
import { HiddenStats } from "./hidden-stats";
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
 * button, then (#30) their quiz stats and listening stats with the range filter. Each kind of
 * stats follows the owner's privacy setting (#32): when it hides them from the visitor, a locked
 * card says why (the listener title stays). On your own `/u/<username>` you see all your stats,
 * with a note on who else can. Render inside <Suspense> (reads cookies).
 */
export async function PublicProfile({ username }: { username: string }) {
  const profile = await loadPublicProfile(username);
  if (profile === "error") return <PublicProfileError />;

  const viewer = await getCurrentUser();
  const isOwn = viewer?.id === profile.id;

  return (
    <PublicProfileBody
      profile={profile}
      headingLevel="h1"
      loggedIn={Boolean(viewer)}
      actions={
        isOwn ? (
          <Link href={PROFILE_SETTINGS_HREF} className={buttonClasses({ variant: "outline" })}>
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
      note={isOwn ? <OwnProfileNote profile={profile} /> : null}
    />
  );
}

/**
 * Your own public profile the way someone else sees it (#37, Profile settings > Public profile
 * preview): a logged-in fan who doesn't follow you, or one of your followers. The stats sections
 * follow your privacy settings for that visitor (`visibleToOthers`, the same rule as
 * `can_view_stats`); the database would always show them to you. No Follow button and no
 * "this is you" note. Render inside <Suspense> (reads cookies).
 */
export function PublicProfilePreview({
  profile,
  audience,
}: {
  profile: MyProfile;
  audience: PreviewAudience;
}) {
  return (
    <PublicProfileBody
      profile={profile}
      headingLevel="h2"
      loggedIn
      preview={audience}
      actions={null}
      note={null}
    />
  );
}

function PublicProfileBody({
  profile,
  headingLevel,
  loggedIn,
  preview,
  actions,
  note,
}: {
  profile: MyProfile;
  headingLevel: "h1" | "h2";
  loggedIn: boolean;
  preview?: PreviewAudience;
  actions: ReactNode;
  note: ReactNode;
}) {
  const name = profile.nickname || profile.username;
  const gate = { profile, name, loggedIn, preview };

  return (
    <>
      <ProfileHeader
        profile={profile}
        headingLevel={headingLevel}
        listenerTitle={
          <Suspense fallback={<ProfileListenerTitleSkeleton />}>
            <ProfileListenerTitle
              userId={profile.id}
              ownerName={name}
              href={`#${PUBLIC_LISTENING_ID}`}
            />
          </Suspense>
        }
        tags={
          <Suspense fallback={null}>
            <ProfileTags profileId={profile.id} />
          </Suspense>
        }
        follows={
          <Suspense fallback={<FollowCountsSkeleton />}>
            <FollowCounts username={profile.username} userId={profile.id} />
          </Suspense>
        }
        actions={actions}
      />
      {note}
      <Suspense fallback={<QuizStatsSkeleton />}>
        <StatsGate kind="quiz" {...gate}>
          <QuizStatsSection userId={profile.id} ownerName={name} />
        </StatsGate>
      </Suspense>
      <Suspense fallback={<PublicListeningStatsSkeleton />}>
        <StatsGate kind="listening" {...gate}>
          <PublicListeningStats userId={profile.id} name={name} />
        </StatsGate>
      </Suspense>
      <Suspense fallback={<AchievementsSkeleton />}>
        <AchievementsSection
          userId={profile.id}
          ownerName={name}
          preview={
            preview
              ? { visibility: profile.statsVisibility, follower: preview === "followers" }
              : undefined
          }
        />
      </Suspense>
    </>
  );
}

/**
 * Shows `children` (the stats section) when the visitor may see this kind of stats (#32), else a
 * locked card. A failed check shows the section: the stats functions check again themselves. In
 * the preview (#37) the owner's setting decides for the pretend visitor.
 */
async function StatsGate({
  kind,
  profile,
  name,
  loggedIn,
  preview,
  children,
}: {
  kind: StatsKind;
  profile: MyProfile;
  name: string;
  loggedIn: boolean;
  preview?: PreviewAudience;
  children: ReactNode;
}) {
  const visibility = profile.statsVisibility[kind];
  if (preview) {
    if (visibleToOthers(visibility, preview === "followers")) return children;
  } else {
    const access = await getStatsViewAccess(profile.id);
    if (!access || access[kind]) return children;
  }
  const hidden = (
    <HiddenStats
      kind={kind}
      visibility={visibility}
      name={name}
      username={profile.username}
      loggedIn={loggedIn}
    />
  );
  // The listener title badge links to the listening stats, also when they're locked.
  return kind === "listening" ? (
    <div id={PUBLIC_LISTENING_ID} className="scroll-mt-24">
      {hidden}
    </div>
  ) : (
    hidden
  );
}

/** On your own public profile: you see everything, others see what your settings allow. */
function OwnProfileNote({ profile }: { profile: MyProfile }) {
  const { listening, quiz } = profile.statsVisibility;
  const linkClasses = "text-gold-300 hover:text-gold-200 underline underline-offset-4";
  const audience =
    listening === quiz
      ? `Your listening and quiz stats are visible to ${audienceText(listening)}.`
      : `Your listening stats are visible to ${audienceText(listening)}, your quiz stats to ${audienceText(quiz)}.`;
  return (
    <p className="text-muted text-sm">
      This is your public profile. {audience} You always see all of your own stats.{" "}
      <Link href={settingsHref("privacy")} className={linkClasses}>
        Change who can see them
      </Link>{" "}
      or{" "}
      <Link href="/profile" className={linkClasses}>
        go back to your own profile page
      </Link>
      .
    </p>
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
