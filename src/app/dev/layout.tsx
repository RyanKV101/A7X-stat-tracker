import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui";
import { DevNoticeProvider } from "@/components/dev/dev-action";
import { DevNav, type DevNavItem } from "@/components/dev/dev-nav";
import { requireStaff } from "@/lib/dev/access";
import { hasDevPowers, panelName, STAFF_ROLE_LABELS } from "@/lib/dev/roles";

export const metadata: Metadata = {
  title: "Dev panel",
  robots: { index: false, follow: false },
};

/**
 * Shell of the hidden dev panel (#33; for every staff role since #34). The proxy already answers
 * 404 on `/dev` for everyone without a staff role; `DevGate` checks again while rendering (in case the proxy didn't run), before anything of
 * the panel is shown. The fallback says nothing about the panel.
 */
export default function DevLayout({ children }: LayoutProps<"/dev">) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
        <Suspense fallback={<DevSkeleton />}>
          <DevGate>{children}</DevGate>
        </Suspense>
      </div>
    </Container>
  );
}

async function DevGate({ children }: { children: ReactNode }) {
  const role = await requireStaff();
  const items: DevNavItem[] = [
    { href: "/dev", label: "Users", icon: "users" },
    ...(hasDevPowers(role)
      ? ([
          { href: "/dev/dashboard", label: "Dashboard", icon: "dashboard" },
          { href: "/dev/audit", label: "Audit log", icon: "audit" },
          { href: "/dev/site", label: "Site switches", icon: "site" },
          { href: "/dev/unverified", label: "Unverified sign-ups", icon: "unverified" },
          { href: "/dev/quiz", label: "Quiz", icon: "quiz" },
          { href: "/dev/discography", label: "Discography", icon: "discography" },
          { href: "/dev/titles", label: "Titles", icon: "titles" },
          { href: "/dev/achievements", label: "Achievements", icon: "achievements" },
        ] satisfies DevNavItem[])
      : []),
    { href: "/dev/team", label: "Team", icon: "team" },
  ];
  return (
    <>
      <PageHeader eyebrow={`Team only · ${STAFF_ROLE_LABELS[role]}`} title={panelName(role)} />
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[14rem_minmax(0,1fr)] md:items-start">
        <DevNav items={items} />
        <div className="min-w-0">
          <DevNoticeProvider>{children}</DevNoticeProvider>
        </div>
      </div>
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
