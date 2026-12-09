import type { Metadata } from "next";
import { Suspense } from "react";

import {
  SecuritySettings,
  SecuritySettingsSkeleton,
} from "@/components/settings/security-settings";
import { parseEmailNotice } from "@/lib/settings";

export const metadata: Metadata = { title: "Security · Account settings" };

export default function SecuritySettingsPage({ searchParams }: PageProps<"/settings/security">) {
  const notice = searchParams.then(({ email }) => parseEmailNotice(email));

  return (
    <Suspense fallback={<SecuritySettingsSkeleton />}>
      <SecuritySettings notice={notice} />
    </Suspense>
  );
}
