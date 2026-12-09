import type { Metadata } from "next";
import { Suspense } from "react";

import { DevDiscography } from "@/components/dev/dev-discography-pages";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Discography · Dev panel" };

/** `/dev/discography` (#35, owner + devs): every release, and adding one from Spotify. */
export default function DevDiscographyPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevDiscography />
    </Suspense>
  );
}
