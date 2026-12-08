import type { Metadata } from "next";
import { Suspense } from "react";

import { DevUnverifiedList } from "@/components/dev/dev-unverified-list";
import { Skeleton } from "@/components/ui";
import { toPageNumber } from "@/lib/dev/unverified";

export const metadata: Metadata = { title: "Unverified sign-ups · Dev panel" };

/** `/dev/unverified` (#34, owner + devs): sign-ups that never confirmed their email. `?page=`. */
export default async function DevUnverifiedPage({ searchParams }: PageProps<"/dev/unverified">) {
  const { page } = await searchParams;
  const pageNumber = toPageNumber(page);
  return (
    <Suspense key={pageNumber} fallback={<Skeleton className="h-64 w-full" />}>
      <DevUnverifiedList page={pageNumber} />
    </Suspense>
  );
}
