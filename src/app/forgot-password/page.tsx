import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { FormAlert } from "@/components/auth/form-alert";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <Container className="flex max-w-md flex-col gap-8 py-12">
      <PageHeader
        eyebrow="No worries"
        title="Forgot password"
        description="Enter your email and we'll send you a link to choose a new password."
      />
      <Suspense fallback={<AuthFormSkeleton fields={1} />}>
        <ForgotPasswordContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function ForgotPasswordContent({
  searchParams,
}: Pick<PageProps<"/forgot-password">, "searchParams">) {
  const { error } = await searchParams;
  return (
    <AuthCard>
      <div className="flex flex-col gap-5">
        {error === "link_expired" && (
          <FormAlert>
            That reset link has expired or was already used. Request a new one below.
          </FormAlert>
        )}
        <ForgotPasswordForm />
      </div>
    </AuthCard>
  );
}
