import type { Metadata } from "next";
import { Suspense } from "react";

import { DevTitlesPage } from "@/components/dev/dev-titles-page";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Listener titles · Dev panel" };

/** `/dev/titles` (#35, owner + devs): the listener titles and their minutes per range. */
export default function DevListenerTitlesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevTitlesPage />
    </Suspense>
  );
}
