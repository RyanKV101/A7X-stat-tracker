import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileEditor, ProfileEditorSkeleton } from "@/components/profile/profile-editor";

export const metadata: Metadata = { title: "Edit profile" };

export default function ProfileEditPage({ searchParams }: PageProps<"/profile/edit">) {
  const welcome = searchParams.then(({ welcome }) => welcome === "1");

  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <PageHeader
          eyebrow="Your corner"
          title="Edit profile"
          description="Your profile picture, banner, nickname, bio and username. Each part saves on its own and shows up on your profile right away."
        />
        <Suspense fallback={<ProfileEditorSkeleton />}>
          <ProfileEditor welcome={welcome} />
        </Suspense>
      </div>
    </Container>
  );
}
