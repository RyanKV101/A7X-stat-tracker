import type { Metadata } from "next";
import { Suspense } from "react";

import {
  ListeningDataSettings,
  ListeningDataSettingsSkeleton,
} from "@/components/settings/listening-data-settings";

export const metadata: Metadata = { title: "Listening data · Account settings" };

export default function ListeningDataSettingsPage() {
  return (
    <Suspense fallback={<ListeningDataSettingsSkeleton />}>
      <ListeningDataSettings />
    </Suspense>
  );
}
