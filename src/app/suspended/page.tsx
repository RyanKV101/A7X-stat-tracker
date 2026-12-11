import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "@/components/link";
import { Suspense } from "react";

import { LockIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { buttonClasses, EmptyState, Skeleton } from "@/components/ui";
import { decodeSuspendedNotice, SUSPENDED_COOKIE } from "@/lib/auth/session-status";
import { PRIVACY_CONTACT_EMAIL } from "@/lib/privacy";
import { formatStatsDateTime } from "@/lib/stats/export-request";

export const metadata: Metadata = { title: "Account suspended", robots: { index: false } };

/**
 * Where the proxy sends a user it just logged out because their account is suspended (fix after
 * #34). The end date and reason come from a short-lived cookie the proxy set at that moment (only
 * the user themselves ever gets it); without it the page shows a plain notice.
 */
export default function SuspendedPage() {
  return (
    <Container className="py-12">
      <div className="mx-auto w-full max-w-3xl">
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <SuspendedNotice />
        </Suspense>
      </div>
    </Container>
  );
}

async function SuspendedNotice() {
  const notice = decodeSuspendedNotice((await cookies()).get(SUSPENDED_COOKIE)?.value);
  const until = notice?.until ? formatStatsDateTime(new Date(notice.until)) : null;

  return (
    <EmptyState
      as="h1"
      icon={<LockIcon />}
      title="Your account is suspended"
      description={
        <span className="flex flex-col gap-3">
          <span>
            {notice
              ? until
                ? `You've been logged out. You can log in again after ${until}.`
                : "You've been logged out until the team lifts the suspension."
              : "You've been logged out. While your account is suspended you can't log in, and your profile isn't visible to others."}
          </span>
          {notice?.reason && (
            <span>
              Reason from the team: <span className="text-foreground">“{notice.reason}”</span>
            </span>
          )}
          <span>
            Think this is a mistake? Email{" "}
            <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className="text-gold-300 underline">
              {PRIVACY_CONTACT_EMAIL}
            </a>
            .
          </span>
        </span>
      }
      action={
        <Link href="/" className={buttonClasses({ variant: "outline" })}>
          Back to home
        </Link>
      }
    />
  );
}
