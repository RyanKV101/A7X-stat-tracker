import type { Metadata } from "next";
import Link from "@/components/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/signup-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClasses } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadSiteSettings } from "@/lib/site-settings";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Sign up to save your quiz scores, get a profile and unlock your listening stats.",
};

export default function SignUpPage() {
  return (
    <Container className="flex max-w-md flex-col gap-8 py-12">
      <PageHeader
        eyebrow="Join the fans"
        title="Create an account"
        description="Save your quiz scores, get your own profile and unlock your listening stats."
      />
      <Suspense fallback={<AuthFormSkeleton fields={4} />}>
        <SignUpContent />
      </Suspense>
    </Container>
  );
}

async function SignUpContent() {
  const [user, settings] = await Promise.all([getCurrentUser(), loadSiteSettings()]);
  if (user) redirect("/profile");
  // Sign-ups can be switched off in the dev panel (#36).
  if (!settings.signupsEnabled) {
    return (
      <AuthCard>
        <div className="flex flex-col gap-4">
          <h2 className="text-h3 text-foreground">Sign-ups are closed for now</h2>
          <p className="text-muted text-sm">
            We&apos;re not taking new accounts at the moment. Please check back later. Already have
            an account? You can still log in.
          </p>
          <Link href="/login" className={buttonClasses({ className: "self-start" })}>
            Log in
          </Link>
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard>
      <SignUpForm />
    </AuthCard>
  );
}
