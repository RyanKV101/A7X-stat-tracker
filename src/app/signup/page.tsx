import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/signup-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/auth/current-user";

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
  if (await getCurrentUser()) redirect("/profile");
  return (
    <AuthCard>
      <SignUpForm />
    </AuthCard>
  );
}
