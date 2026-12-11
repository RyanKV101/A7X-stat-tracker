import type { Metadata } from "next";
import Link from "@/components/link";

import { AlertIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { buttonClasses, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Link expired", robots: { index: false } };

/**
 * Where a verification link that expired, was already used or isn't valid ends up (sign-up fix).
 * It used to go to `/login?error=link_expired`, but the login page sends someone who is logged
 * in (in that browser, maybe as another account) straight on to their profile, so they never
 * saw the message. This page shows it to everyone. A new link comes from logging in with the
 * account's email and password (the verification screen has a "send again" button).
 */
export default function LinkExpiredPage() {
  return (
    <Container className="py-12">
      <div className="mx-auto w-full max-w-3xl">
        <EmptyState
          as="h1"
          icon={<AlertIcon />}
          title="This link has expired or was already used"
          description="Verification links work once and for 24 hours, and sending a new one makes the older ones stop working. Not verified yet? Log in with your email and password and we'll show you where to get a new link. Already verified? Just log in."
          action={
            <>
              <Link href="/login" className={buttonClasses()}>
                Log in
              </Link>
              <Link href="/" className={buttonClasses({ variant: "outline" })}>
                Back to home
              </Link>
            </>
          }
        />
      </div>
    </Container>
  );
}
