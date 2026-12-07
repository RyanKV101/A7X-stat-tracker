import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { FanResults } from "@/components/social/fan-results";
import { FanSearchBox } from "@/components/social/fan-search-box";
import { FollowListSkeleton } from "@/components/social/follow-list";
import { Skeleton } from "@/components/ui";
import { normalizeFanQuery } from "@/lib/social/search-query";

export const metadata: Metadata = {
  title: "Fans",
  description: "Find other Avenged Sevenfold fans by username or nickname and follow them.",
};

export default function FansPage({ searchParams }: PageProps<"/fans">) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <PageHeader
          eyebrow="Community"
          title="Fans"
          description="Find other fans by username or nickname, check out their stats and follow them."
        />
        <Suspense fallback={<FanSearchSkeleton />}>
          <FanSearch searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function FanSearch({ searchParams }: Pick<PageProps<"/fans">, "searchParams">) {
  const { q } = await searchParams;
  const query = normalizeFanQuery(Array.isArray(q) ? q[0] : q);

  return (
    <FanSearchBox query={query}>
      {/* No key: while a new search loads, the previous results stay instead of a skeleton. */}
      <Suspense fallback={<FollowListSkeleton />}>
        <FanResults query={query} />
      </Suspense>
    </FanSearchBox>
  );
}

function FanSearchSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-32 w-full rounded-lg sm:h-34" />
      <FollowListSkeleton />
    </div>
  );
}
