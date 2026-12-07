import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";

export const metadata: Metadata = {
  title: "Dev panel",
  robots: { index: false, follow: false },
};

/**
 * Shell of the hidden dev panel (#33). The proxy already answers 404 on `/dev` for everyone but
 * devs; `DevGate` checks again while rendering (in case the proxy didn't run), before anything of
 * the panel is shown. The fallback says nothing about the panel.
 */
export default function DevLayout({ children }: LayoutProps<"/dev">) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <Suspense fallback={<DevSkeleton />}>
          <DevGate>{children}</DevGate>
        </Suspense>
      </div>
    </Container>
  );
}

async function DevGate({ children }: { children: ReactNode }) {
  await requireDev();
  return (
    <>
      <PageHeader
        eyebrow="Dev only"
        title="Dev panel"
        description="Hidden tools for devs. Only accounts with the dev role can open this page, and every change made here is written to the audit log."
      />
      {children}
    </>
  );
}

function DevSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
