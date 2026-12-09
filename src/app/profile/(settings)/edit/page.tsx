import type { Metadata } from "next";
import { Suspense } from "react";

import { ProfileEditor, ProfileEditorSkeleton } from "@/components/profile/profile-editor";

export const metadata: Metadata = { title: "Edit profile" };

export default function ProfileEditPage({ searchParams }: PageProps<"/profile/edit">) {
  const welcome = searchParams.then(({ welcome }) => welcome === "1");

  return (
    <Suspense fallback={<ProfileEditorSkeleton />}>
      <ProfileEditor welcome={welcome} />
    </Suspense>
  );
}
