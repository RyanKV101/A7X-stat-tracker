import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileSettingsNav } from "@/components/settings/profile-settings-nav";

/**
 * Profile settings (#37): the editor (`/profile/edit`) and the public profile preview
 * (`/profile/preview`), with the two buttons to switch above the banner. Reads no session itself.
 */
export default function ProfileSettingsLayout({ children }: { children: ReactNode }) {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <PageHeader
          eyebrow="Your corner"
          title="Profile settings"
          description="Your profile picture, banner, nickname, bio and username. Each part saves on its own; check the preview to see your profile the way other fans do."
        />
        <ProfileSettingsNav />
        {children}
      </div>
    </Container>
  );
}
