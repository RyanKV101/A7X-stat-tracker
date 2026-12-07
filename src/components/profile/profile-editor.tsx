import Link from "next/link";
import { redirect } from "next/navigation";

import { FormAlert } from "@/components/auth/form-alert";
import { AlertIcon } from "@/components/icons";
import { buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import { getMyProfile } from "@/lib/profile/profile";

import { ProfileDetailsForm } from "./profile-details-form";
import { ProfileImagesEditor } from "./profile-images-editor";
import { ProfilePrivacyForm } from "./profile-privacy-form";
import { ProfileUsernameForm } from "./profile-username-form";

/**
 * Edit profile (#16 setup, #17 edit): pictures, nickname/bio, username and (#32) who can see
 * your stats, for the logged-in user. Every part saves on its own. Reads cookies, so render it inside <Suspense>.
 * Logged-out visitors go to the login page and come back here.
 */
export async function ProfileEditor({ welcome }: { welcome: Promise<boolean> }) {
  const [result, isWelcome] = await Promise.all([getMyProfile(), welcome]);
  if (result.status === "logged-out") redirect("/login?next=/profile/edit");
  if (result.status === "error") {
    return (
      <EmptyState
        icon={<AlertIcon />}
        title="Couldn't load your profile"
        description="Something went wrong on our side. Please try again in a moment."
        action={
          <Link href="/profile" className={buttonClasses({ variant: "outline" })}>
            Back to my profile
          </Link>
        }
      />
    );
  }
  const { profile } = result;

  return (
    <div className="flex flex-col gap-8">
      {/* Set by /auth/confirm after verifying the sign-up email (#15). */}
      {isWelcome && (
        <FormAlert tone="success">
          Your email is verified and you&apos;re logged in. Welcome to the A7X Stat Tracker, @
          {profile.username}! Make your profile yours below, or skip this for now.
        </FormAlert>
      )}
      <ProfileImagesEditor
        userId={profile.id}
        displayName={profile.nickname || profile.username}
        username={profile.username}
        avatarUrl={profile.avatarUrl}
        bannerUrl={profile.bannerUrl}
      />
      <ProfileDetailsForm nickname={profile.nickname} bio={profile.bio} />
      <ProfileUsernameForm username={profile.username} />
      <ProfilePrivacyForm settings={profile.statsVisibility} />
      <div className="flex flex-wrap gap-3">
        <Link href="/profile" className={buttonClasses({ variant: "outline" })}>
          {isWelcome ? "Skip for now" : "View my profile"}
        </Link>
      </div>
    </div>
  );
}

export function ProfileEditorSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <Card className="overflow-hidden">
        <Skeleton className="aspect-[3/1] w-full rounded-none" />
        <div className="flex flex-col gap-6 px-6 pb-6">
          <div className="-mt-12 flex items-end gap-4 sm:-mt-16">
            <Skeleton className="size-28 rounded-full sm:size-32" />
            <div className="flex flex-col gap-2 pb-1">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        </div>
      </Card>
      <Card className="flex flex-col gap-5 p-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-10" />
        <Skeleton className="h-28" />
        <Skeleton className="h-10 w-24" />
      </Card>
      <Card className="flex flex-col gap-5 p-6">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10 w-36" />
      </Card>
      <Card className="flex flex-col gap-5 p-6">
        <Skeleton className="h-6 w-24" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-10 w-48" />
      </Card>
    </div>
  );
}
