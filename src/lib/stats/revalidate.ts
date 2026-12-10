import { revalidatePath } from "next/cache";

import { LISTENING_DATA_HREF } from "@/lib/settings";

/**
 * After listening data changed (upload, ListenBrainz connect / sync / disconnect, export request):
 * the stats page and Settings > Listening data (#41), which shows the data sources. Server only.
 */
export function revalidateListeningPages() {
  revalidatePath("/stats");
  revalidatePath(LISTENING_DATA_HREF);
}
