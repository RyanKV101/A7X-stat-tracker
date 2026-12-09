import { redirect } from "next/navigation";

import { ProfilePrivacyForm } from "@/components/profile/profile-privacy-form";
import { getMyProfile } from "@/lib/profile/profile";
import { settingsHref } from "@/lib/settings";

import { SettingsLoadError, SettingsSkeleton } from "./settings-states";

/**
 * Settings > Privacy (#37): who can see your listening and quiz stats (#32's form, moved here from
 * `/profile/edit`). Reads cookies, so render it inside <Suspense>.
 */
export async function PrivacySettings() {
  const result = await getMyProfile();
  if (result.status === "logged-out") redirect(`/login?next=${settingsHref("privacy")}`);
  if (result.status === "error") return <SettingsLoadError />;
  return <ProfilePrivacyForm settings={result.profile.statsVisibility} />;
}

export function PrivacySettingsSkeleton() {
  return <SettingsSkeleton cards={[3]} />;
}
