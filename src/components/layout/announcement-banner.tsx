import { AlertIcon } from "@/components/icons";
import { loadSiteSettings } from "@/lib/site-settings";

import { Container } from "./container";

/**
 * Site-wide announcement (#36), right under the header on every page while a dev has it switched
 * on in the panel. Reads the cached site settings, so it's part of the static shell.
 */
export async function AnnouncementBanner() {
  const { announcementEnabled, announcementText } = await loadSiteSettings();
  if (!announcementEnabled || !announcementText) return null;

  return (
    <aside aria-label="Announcement" className="border-gold-800 bg-gold-900 border-b">
      <Container className="text-gold-200 flex items-start gap-3 py-3 text-sm">
        <AlertIcon className="text-gold-400 mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{announcementText}</p>
      </Container>
    </aside>
  );
}
