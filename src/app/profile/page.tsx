import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { LogOutButton } from "@/components/auth/logout-button";
import { LockIcon, ProfileIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { QuizStatsSection, QuizStatsSkeleton } from "@/components/quiz/quiz-stats";
import { buttonClasses, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const [user, { welcome }] = await Promise.all([getCurrentUser(), searchParams]);

  return (
    <Container className="flex flex-col gap-10 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader eyebrow="Your corner" title="Profile" />
        {user && <LogOutButton />}
      </div>
      {user ? (
        <>
          {/* Set by /auth/confirm after verifying the sign-up email (#15). */}
          {welcome === "1" && (
            <FormAlert tone="success">
              Your email is verified and you&apos;re logged in. Welcome to the A7X Stat Tracker,{" "}
              {user.username ? `@${user.username}` : user.name}!
            </FormAlert>
          )}
          <Suspense fallback={<QuizStatsSkeleton />}>
            <QuizStatsSection userId={user.id} />
          </Suspense>
          <EmptyState
            icon={<ProfileIcon />}
            title={`Welcome, ${user.name}`}
            description="Your picture, banner, bio and listening stats are coming soon."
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
