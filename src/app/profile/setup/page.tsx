import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileSetup, ProfileSetupSkeleton } from "@/components/profile/profile-setup";

export const metadata: Metadata = { title: "Set up your profile" };

export default function ProfileSetupPage({ searchParams }: PageProps<"/profile/setup">) {
  const welcome = searchParams.then(({ welcome }) => welcome === "1");

  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <PageHeader
          eyebrow="Your corner"
          title="Set up your profile"
          description="Add a profile picture, a banner, a nickname and a short bio, so your profile feels like yours."
        />
        <Suspense fallback={<ProfileSetupSkeleton />}>
          <ProfileSetup welcome={welcome} />
        </Suspense>
      </div>
    </Container>
  );
}
