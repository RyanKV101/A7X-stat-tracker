import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { ProfileHeaderSkeleton } from "@/components/profile/profile-header";
import { PublicProfile } from "@/components/social/public-profile";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}` };
}

export default function PublicProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <Suspense fallback={<ProfileHeaderSkeleton />}>
          <PublicProfileFromParams params={params} />
        </Suspense>
      </div>
    </Container>
  );
}

async function PublicProfileFromParams({ params }: Pick<PageProps<"/u/[username]">, "params">) {
  const { username } = await params;
  return <PublicProfile username={username} />;
}
