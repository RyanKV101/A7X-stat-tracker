import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { FollowListPage, FollowListPageSkeleton } from "@/components/social/follow-list-page";
import { parseListPage } from "@/lib/social/follows";

export async function generateMetadata({
  params,
}: PageProps<"/u/[username]/following">): Promise<Metadata> {
  const { username } = await params;
  return { title: `Following · @${username}` };
}

export default function FollowingPage({
  params,
  searchParams,
}: PageProps<"/u/[username]/following">) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <Suspense fallback={<FollowListPageSkeleton />}>
          <List params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function List({ params, searchParams }: PageProps<"/u/[username]/following">) {
  const [{ username }, { page }] = await Promise.all([params, searchParams]);
  return <FollowListPage username={username} kind="following" page={parseListPage(page)} />;
}
