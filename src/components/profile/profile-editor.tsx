import Link from "@/components/link";
import { redirect } from "next/navigation";

import { FormAlert } from "@/components/auth/form-alert";
import { AlertIcon } from "@/components/icons";
import { LegacyHashRedirect } from "@/components/settings/legacy-hash-redirect";
import { buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import { getMyProfile } from "@/lib/profile/profile";
import { settingsHref } from "@/lib/settings";

import { ProfileDetailsForm } from "./profile-details-form";
import { ProfileImagesEditor } from "./profile-images-editor";
import { ProfileUsernameForm } from "./profile-username-form";

/**
 * Edit profile (#16 setup, #17 edit): pictures, nickname/bio and username for the logged-in user.
 * Every part saves on its own. Who can see your stats (#32) moved to Settings > Privacy in #37;
 * old `/profile/edit#privacy` links are forwarded there. Reads cookies, so render it inside
 * <Suspense>. Logged-out visitors go to the login page and come back here.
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
      <LegacyHashRedirect />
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/profile" className={buttonClasses({ variant: "outline" })}>
          {isWelcome ? "Skip for now" : "View my profile"}
        </Link>
        <p className="text-muted text-sm">
          Who can see your stats is in{" "}
          <Link
            href={settingsHref("privacy")}
            className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
          >
            Account settings &rsaquo; Privacy
          </Link>
          .
        </p>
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
    </div>
  );
}
