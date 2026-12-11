"use client";

import Link from "@/components/link";
import { useEffect, useRef, useState } from "react";

import { claimAchievements, type ClaimAchievementsResult } from "@/app/achievements/actions";
import { CloseIcon } from "@/components/icons";
import {
  ACHIEVEMENT_CHECK_EVENT,
  ACHIEVEMENTS_ANCHOR,
  achievementInfo,
  type AchievementCheck,
  type AchievementId,
} from "@/lib/achievements/achievements";

import { AchievementEmblem } from "./achievement-emblem";

/** How long a toast stays (paused while hovered or focused). */
const TOAST_MS = 8000;
/** Coming back to the tab after this long checks again (e.g. a team member followed back). */
const RECHECK_MS = 10 * 60 * 1000;

/**
 * The achievement watcher (#48), rendered for logged-in users only. Checks once when the site
 * loads, again on `ACHIEVEMENT_CHECK_EVENT` (quiz answer, easter egg, follow, new plays) and when
 * the tab comes back after a while, and shows a small toast for every achievement the database
 * returns as earned-but-not-shown. Checks run one after another, never in parallel.
 */
export function AchievementToasts() {
  const [toasts, setToasts] = useState<AchievementId[]>([]);

  useEffect(() => {
    let disposed = false;
    let lastCheck = 0;
    let chain: Promise<void> = Promise.resolve();

    const run = (check: AchievementCheck) => {
      chain = chain.then(async () => {
        if (disposed) return;
        lastCheck = Date.now();
        const { earned } = await claimAchievements(check).catch((): ClaimAchievementsResult => ({
          earned: [],
        }));
        if (disposed || earned.length === 0) return;
        setToasts((current) => [
          ...current,
          ...earned.map((a) => a.id).filter((id) => !current.includes(id)),
        ]);
      });
    };

    const onCheck = (event: Event) => {
      const detail = (event as CustomEvent<AchievementCheck>).detail;
      if (detail) run(detail);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck > RECHECK_MS) {
        run({ scope: "all" });
      }
    };

    run({ scope: "all" });
    window.addEventListener(ACHIEVEMENT_CHECK_EVENT, onCheck);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      window.removeEventListener(ACHIEVEMENT_CHECK_EVENT, onCheck);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const dismiss = (id: AchievementId) => setToasts((current) => current.filter((t) => t !== id));

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3"
    >
      {toasts.map((id) => (
        <AchievementToast key={id} id={id} onDismiss={() => dismiss(id)} />
      ))}
    </div>
  );
}

function AchievementToast({ id, onDismiss }: { id: AchievementId; onDismiss: () => void }) {
  const info = achievementInfo(id);
  const [paused, setPaused] = useState(false);
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dismissRef.current(), TOAST_MS);
    return () => clearTimeout(timer);
  }, [paused]);

  if (!info) return null;

  return (
    <div
      className="achievement-toast border-gold-700 bg-surface-raised shadow-raised border-l-gold-400 pointer-events-auto flex items-start gap-3 rounded-md border border-l-2 p-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <AchievementEmblem category={info.category} className="size-10" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-eyebrow text-gold-400 font-semibold uppercase">Achievement unlocked</p>
        <p className="font-display text-gold-300 text-base font-semibold">{info.name}</p>
        <p className="text-muted text-sm">{info.description}</p>
        <Link
          href={`/profile#${ACHIEVEMENTS_ANCHOR}`}
          onClick={onDismiss}
          className="text-gold-300 hover:text-gold-200 mt-1 self-start text-sm font-semibold hover:underline focus-visible:underline"
        >
          See your achievements
        </Link>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`Dismiss "${info.name}"`}
        className="text-subtle hover:text-foreground focus-visible:ring-ring -mt-1 -mr-1 rounded-xs p-1 focus-visible:ring-2 focus-visible:outline-none"
      >
        <CloseIcon className="size-4" />
      </button>
    </div>
  );
}
