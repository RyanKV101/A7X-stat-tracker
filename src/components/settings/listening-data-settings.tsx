import { redirect } from "next/navigation";

import { DeleteListeningData } from "@/components/account/delete-listening-data";
import { ListeningDataSources } from "@/components/stats/listening-data-sources";
import { LISTENING_DATA_HREF } from "@/lib/settings";
import { loadSiteSettings } from "@/lib/site-settings";
import { getStatsAccess } from "@/lib/stats/access";

import { SettingsLoadError, SettingsSkeleton } from "./settings-states";

/**
 * Settings > Listening data (#37): where your listening data comes from (#41: "Your ListenBrainz"
 * and "Your Spotify data" with the upload, moved here from /stats) and, below that, deleting your
 * listening data (#28). Reads cookies, so render it inside <Suspense>.
 */
export async function ListeningDataSettings() {
  const [result, settings] = await Promise.all([getStatsAccess(), loadSiteSettings()]);
  if (result.status === "logged-out") redirect(`/login?next=${LISTENING_DATA_HREF}`);
  if (result.status === "error") return <SettingsLoadError />;
  return (
    <div className="flex flex-col gap-8">
      <ListeningDataSources access={result.access} uploadsOn={settings.spotifyUploadsEnabled} />
      <DeleteListeningData />
    </div>
  );
}

export function ListeningDataSettingsSkeleton() {
  return <SettingsSkeleton cards={[3, 2, 2]} />;
}
