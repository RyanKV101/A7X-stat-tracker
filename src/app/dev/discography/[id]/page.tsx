import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DevRelease } from "@/components/dev/dev-discography-pages";
import { Skeleton } from "@/components/ui";
import { toContentId } from "@/lib/dev/content-ids";

export const metadata: Metadata = { title: "Release · Dev panel" };

/** `/dev/discography/<id>` (#35, owner + devs): one release and its songs. */
export default async function DevReleasePage({ params }: PageProps<"/dev/discography/[id]">) {
  const id = toContentId((await params).id);
  if (id === null) notFound();
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevRelease albumId={id} />
    </Suspense>
  );
}
