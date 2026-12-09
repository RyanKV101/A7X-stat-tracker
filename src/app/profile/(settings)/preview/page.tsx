import type { Metadata } from "next";
import { Suspense } from "react";

import { ProfileHeaderSkeleton } from "@/components/profile/profile-header";
import { ProfilePreview } from "@/components/settings/profile-preview";
import { parsePreviewAudience } from "@/lib/settings";

export const metadata: Metadata = { title: "Public profile preview" };

export default function ProfilePreviewPage({ searchParams }: PageProps<"/profile/preview">) {
  const audience = searchParams.then(({ as }) => parsePreviewAudience(as));

  return (
    <Suspense fallback={<ProfileHeaderSkeleton />}>
      <ProfilePreview audience={audience} />
    </Suspense>
  );
}
