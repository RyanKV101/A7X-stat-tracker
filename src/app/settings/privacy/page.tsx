import type { Metadata } from "next";
import { Suspense } from "react";

import { PrivacySettings, PrivacySettingsSkeleton } from "@/components/settings/privacy-settings";

export const metadata: Metadata = { title: "Privacy · Account settings" };

export default function PrivacySettingsPage() {
  return (
    <Suspense fallback={<PrivacySettingsSkeleton />}>
      <PrivacySettings />
    </Suspense>
  );
}
