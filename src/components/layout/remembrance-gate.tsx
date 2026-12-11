import { loadSiteSettings } from "@/lib/site-settings";

import { RemembranceDay, VigilThemeOff } from "./remembrance-day";

/**
 * Mounts `RemembranceDay` while the anniversaries switch (#47) is on. Reads the cached site
 * settings, so it's part of the static shell, like the announcement banner. While the switch is
 * off, a vigil theme someone turned on earlier that day is taken off again.
 */
export async function RemembranceGate() {
  const { anniversariesEnabled } = await loadSiteSettings();
  return anniversariesEnabled ? <RemembranceDay /> : <VigilThemeOff />;
}
