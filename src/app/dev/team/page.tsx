import type { Metadata } from "next";
import { Suspense } from "react";

import { DevTeam } from "@/components/dev/dev-team";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Team · Dev panel" };

/** `/dev/team` (#34): who has which role; the owner and head mods manage it. */
export default function DevTeamPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <DevTeam />
    </Suspense>
  );
}
