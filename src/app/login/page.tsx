import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { LogInForm } from "@/components/auth/login-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safeNextPath } from "@/lib/auth/validation";

export const metadata: Metadata = { title: "Log in" };

const NOTICES: Record<string, string> = {
  link_expired:
    "That link has expired or was already used. Log in below; if your email isn't verified yet, we'll offer to send a new link.",
  link_invalid: "That link isn't valid. Log in below, or request a new email.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Container className="flex max-w-md flex-col gap-8 py-12">
      <PageHeader
        eyebrow="Welcome back"
        title="Log in"
        description="Pick up where you left off: your quiz scores, stats and profile."
      />
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const nextParam = typeof params.next === "string" ? params.next : undefined;
  const next = safeNextPath(nextParam);
  if (await getCurrentUser()) redirect(next);

  const notice = typeof params.error === "string" ? NOTICES[params.error] : undefined;

  return (
    <AuthCard>
      <div className="flex flex-col gap-5">
        {notice && <FormAlert>{notice}</FormAlert>}
        <LogInForm next={nextParam ? next : undefined} />
      </div>
    </AuthCard>
  );
}
