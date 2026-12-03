import type { Metadata } from "next";
import { Suspense } from "react";

import {
  AccountSettings,
  AccountSettingsSkeleton,
  type EmailNotice,
} from "@/components/account/account-settings";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Account settings" };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  const notice = searchParams.then(({ email }): EmailNotice =>
    email === "changed" || email === "confirm-other" || email === "link-expired" ? email : null,
  );

  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
        <PageHeader
          eyebrow="Your corner"
          title="Account settings"
          description="Change the email address and password you log in with, delete your listening data or delete your account."
        />
        <Suspense fallback={<AccountSettingsSkeleton />}>
          <AccountSettings notice={notice} />
        </Suspense>
      </div>
    </Container>
  );
}
