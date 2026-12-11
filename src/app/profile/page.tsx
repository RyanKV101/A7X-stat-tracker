import type { Metadata } from "next";
import Link from "@/components/link";
import { Suspense } from "react";

import {
  AchievementsSection,
  AchievementsSkeleton,
} from "@/components/achievements/achievements-section";
import { AlertIcon, EditIcon, LockIcon, SettingsIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import {
  ListeningStatsPreview,
  ListeningStatsPreviewSkeleton,
} from "@/components/profile/listening-stats-preview";
import { ProfileHeader, ProfileHeaderSkeleton } from "@/components/profile/profile-header";
import {
  ProfileListenerTitle,
  ProfileListenerTitleSkeleton,
} from "@/components/profile/profile-listener-title";
import { ProfileTags } from "@/components/profile/profile-tags-slot";
import { QuizStatsSection, QuizStatsSkeleton } from "@/components/quiz/quiz-stats";
import { FollowCounts, FollowCountsSkeleton } from "@/components/social/follow-counts";
import { buttonClasses, Card, EmptyState } from "@/components/ui";
import { getMyProfile, type MyProfile } from "@/lib/profile/profile";
import { ACCOUNT_SETTINGS_HREF, PROFILE_SETTINGS_HREF } from "@/lib/settings";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <Suspense fallback={<ProfileSkeleton />}>
          <Profile />
        </Suspense>
      </div>
    </Container>
  );
}

/** Reads the session, so it streams in inside <Suspense>. */
async function Profile() {
  const result = await getMyProfile();

  if (result.status === "logged-out") {
    return (
      <>
        <PageHeader eyebrow="Your corner" title="Profile" />
        <EmptyState
          icon={<LockIcon />}
          title="Log in to see your profile"
          description="With an account you get a profile, your quiz scores are saved and you can unlock your listening stats."
          action={
            <>
              <Link href="/login?next=/profile" className={buttonClasses()}>
                Log in
              </Link>
              <Link href="/signup" className={buttonClasses({ variant: "outline" })}>
                Create an account
              </Link>
            </>
          }
        />
      </>
    );
  }

  if (result.status === "error") {
    // Never send a logged-in user to /login on a failed query (see getMyProfile).
    return (
      <>
        <PageHeader eyebrow="Your corner" title="Profile" />
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load your profile"
          description="Something went wrong on our side. Please try again in a moment."
        />
      </>
    );
  }

  const { profile } = result;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader eyebrow="Your corner" title="Profile" />
        {/* Two entry points only (#37); the preview and Log out live behind them / in the menus. */}
        <div className="flex flex-wrap gap-3">
          <Link
            href={PROFILE_SETTINGS_HREF}
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            <EditIcon className="size-4" />
            Profile settings
          </Link>
          <Link
            href={ACCOUNT_SETTINGS_HREF}
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            <SettingsIcon className="size-4" />
            Account settings
          </Link>
        </div>
      </div>
      <ProfileHeader
        profile={profile}
        editable
        follows={
          <Suspense fallback={<FollowCountsSkeleton />}>
            <FollowCounts username={profile.username} userId={profile.id} />
          </Suspense>
        }
        listenerTitle={
          <Suspense fallback={<ProfileListenerTitleSkeleton />}>
            <ProfileListenerTitle userId={profile.id} />
          </Suspense>
        }
        tags={
          <Suspense fallback={null}>
            <ProfileTags profileId={profile.id} />
          </Suspense>
        }
      />
      {isEmptyProfile(profile) && <SetUpNudge />}
      <Suspense fallback={<QuizStatsSkeleton />}>
        <QuizStatsSection userId={profile.id} />
      </Suspense>
      <Suspense fallback={<ListeningStatsPreviewSkeleton />}>
        <ListeningStatsPreview userId={profile.id} />
      </Suspense>
      <Suspense fallback={<AchievementsSkeleton />}>
        <AchievementsSection userId={profile.id} />
      </Suspense>
    </>
  );
}

function isEmptyProfile(profile: MyProfile): boolean {
  return !profile.nickname && !profile.bio && !profile.avatarPath && !profile.bannerPath;
}

/** Shown until the user has added anything to their profile (e.g. after skipping the setup). */
function SetUpNudge() {
  return (
    <Card className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-foreground">Make your profile yours</h2>
        <p className="text-muted text-sm">
          Add a profile picture, a banner, a nickname and a short bio.
        </p>
      </div>
      <Link href={PROFILE_SETTINGS_HREF} className={buttonClasses()}>
        Set up your profile
      </Link>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <>
      <PageHeader eyebrow="Your corner" title="Profile" />
      <ProfileHeaderSkeleton />
      <QuizStatsSkeleton />
    </>
  );
}
