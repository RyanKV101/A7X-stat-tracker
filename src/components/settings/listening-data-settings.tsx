import { redirect } from "next/navigation";

import { DeleteListeningData } from "@/components/account/delete-listening-data";
import { getMyProfile } from "@/lib/profile/profile";
import { settingsHref } from "@/lib/settings";

import { SettingsLoadError, SettingsSkeleton } from "./settings-states";

/**
 * Settings > Listening data (#37): deleting your listening data (#28). Room for ListenBrainz and
 * Spotify upload details later; for now those stay on the stats page. Reads cookies, so render it
 * inside <Suspense>.
 */
export async function ListeningDataSettings() {
  const result = await getMyProfile();
  if (result.status === "logged-out") redirect(`/login?next=${settingsHref("listening-data")}`);
  if (result.status === "error") return <SettingsLoadError />;
  return <DeleteListeningData />;
}

export function ListeningDataSettingsSkeleton() {
  return <SettingsSkeleton cards={[2]} />;
}
