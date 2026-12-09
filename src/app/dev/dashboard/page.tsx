import type { Metadata } from "next";
import { Suspense } from "react";

import { DevDashboardPage } from "@/components/dev/dev-dashboard";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard · Dev panel" };

/** `/dev/dashboard` (#36, owner + devs): numbers, sign-ups, the last cron run, problems. */
export default function DevDashboardRoute() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevDashboardPage />
    </Suspense>
  );
}
