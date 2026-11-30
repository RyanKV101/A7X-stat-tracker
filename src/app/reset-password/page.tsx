import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { ResetLinkExpired, ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** Reached through the reset email: /auth/confirm logs you in first, then sends you here. */
export default function ResetPasswordPage() {
  return (
    <Container className="flex max-w-md flex-col gap-8 py-12">
      <PageHeader eyebrow="Almost there" title="Choose a new password" />
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetPasswordContent />
      </Suspense>
    </Container>
  );
}

async function ResetPasswordContent() {
  const user = await getCurrentUser();
  return <AuthCard>{user ? <ResetPasswordForm /> : <ResetLinkExpired />}</AuthCard>;
}
