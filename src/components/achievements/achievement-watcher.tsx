import { getCurrentUser } from "@/lib/auth/current-user";

import { AchievementToasts } from "./achievement-toasts";

/**
 * Renders the achievement watcher + toasts (#48) for logged-in users only, so logged-out visitors
 * never call the check. Reads the session: render inside <Suspense>.
 */
export async function AchievementWatcher() {
  const user = await getCurrentUser();
  return user ? <AchievementToasts /> : null;
}
