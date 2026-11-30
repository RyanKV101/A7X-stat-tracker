import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { LogOutButton } from "@/components/auth/logout-button";
import { EditIcon, LockIcon, ProfileIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { QuizStatsSection, QuizStatsSkeleton } from "@/components/quiz/quiz-stats";
import { buttonClasses, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await getCurrentUser();

  return (
    <Container className="flex flex-col gap-10 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader eyebrow="Your corner" title="Profile" />
        {user && (
          <div className="flex flex-wrap gap-3">
            <Link
              href="/profile/setup"
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              <EditIcon className="size-4" />
              Edit profile
            </Link>
            <LogOutButton />
          </div>
        )}
      </div>
      {user ? (
        <>
          <Suspense fallback={<QuizStatsSkeleton />}>
            <QuizStatsSection userId={user.id} />
          </Suspense>
          <EmptyState
            icon={<ProfileIcon />}
            title={`Welcome, ${user.name}`}
            description="Add a profile picture, a banner, a nickname and a bio to make your profile yours. Your full profile page and listening stats are coming soon."
            action={
              <Link href="/profile/setup" className={buttonClasses()}>
                Set up your profile
              </Link>
            }
          />
        </>
      ) : (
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
      )}
    </Container>
  );
}
