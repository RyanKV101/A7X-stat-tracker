import type { Metadata } from "next";
import { Suspense } from "react";

import { DevSitePage } from "@/components/dev/dev-site-page";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Site switches · Dev panel" };

/** `/dev/site` (#36, owner + devs): feature switches and the announcement banner. */
export default function DevSiteRoute() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevSitePage />
    </Suspense>
  );
}
