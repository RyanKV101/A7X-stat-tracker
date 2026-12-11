"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { syncListenBrainz } from "@/app/stats/actions";
import { requestAchievementCheck } from "@/lib/achievements/achievements";
import type { ListenBrainzStatus } from "@/lib/listenbrainz/connection";

import { LISTENBRAINZ_STALE_MS } from "./listenbrainz-connection";

/** Enough for a normal sync; a big first import continues on the settings page or at night. */
const MAX_STEPS = 20;

/**
 * Quiet ListenBrainz sync on the unlocked /stats page (#41). The "Your ListenBrainz" card moved to
 * Settings > Listening data, but opening /stats should still pick up new plays: when the import
 * isn't finished or the last sync is older than 6 hours, this runs sync steps in the background
 * and refreshes the stats once plays were added. Shows nothing; errors are left to the card in
 * settings and the daily cron. Stops while ListenBrainz prepares an export (no 30 s polling here).
 */
export function ListenBrainzAutoSync({ status }: { status: ListenBrainzStatus }) {
  const router = useRouter();
  const { error, importing, progress, lastSyncedAt } = status;

  useEffect(() => {
    const due =
      error !== "token_invalid" &&
      (importing ||
        progress !== null ||
        !lastSyncedAt ||
        Date.now() - Date.parse(lastSyncedAt) > LISTENBRAINZ_STALE_MS);
    if (!due) return;
    let cancelled = false;
    (async () => {
      let added = 0;
      try {
        for (let steps = 0; steps < MAX_STEPS && !cancelled; steps++) {
          const result = await syncListenBrainz();
          if (result.status === "not-connected") break;
          added += result.added;
          // "waiting" = ListenBrainz is preparing an export; the rest = done or an error.
          if (result.status !== "more") break;
        }
      } catch {
        // Quiet on purpose: the card in settings shows sync problems.
      }
      if (!cancelled && added > 0) {
        router.refresh();
        // New plays can complete an album run (#48).
        requestAchievementCheck({ scope: "listening" });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only on mount: the refresh above re-renders with a fresh status, which isn't due anymore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
