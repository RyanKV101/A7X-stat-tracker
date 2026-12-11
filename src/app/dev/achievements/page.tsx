import type { Metadata } from "next";
import { Suspense } from "react";

import { DevAchievementsPage } from "@/components/dev/dev-achievements-page";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Achievements · Dev panel" };

/** `/dev/achievements` (#48, owner + devs): turn achievements off or on, or delete them. */
export default function DevAchievementsRoute() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevAchievementsPage />
    </Suspense>
  );
}
