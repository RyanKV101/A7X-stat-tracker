import type { Metadata } from "next";
import Link from "@/components/link";

import { CheckIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { buttonClasses, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Account deleted", robots: { index: false } };

/** Where `deleteAccount` (#18) sends you after the account is gone. */
export default function AccountDeletedPage() {
  return (
    <Container className="py-12">
      <div className="mx-auto w-full max-w-3xl">
        <EmptyState
          as="h1"
          icon={<CheckIcon />}
          title="Your account is deleted"
          description="Your profile, images, quiz scores and listening data are gone. Thanks for being part of the A7X Stat Tracker. You're always welcome back."
          action={
            <>
              <Link href="/" className={buttonClasses()}>
                Back to home
              </Link>
              <Link href="/signup" className={buttonClasses({ variant: "outline" })}>
                Create a new account
              </Link>
            </>
          }
        />
      </div>
    </Container>
  );
}
