import { AlertIcon } from "@/components/icons";
import { EmptyState, Skeleton } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  ACHIEVEMENTS_ANCHOR,
  achievementInfo,
  activeAchievements,
  type AchievementCategory,
  type EarnedAchievement,
} from "@/lib/achievements/achievements";
import { getProfileAchievements, loadActiveAchievementIds } from "@/lib/achievements/load";
import {
  type StatsKind,
  type StatsVisibilitySettings,
  visibleToOthers,
} from "@/lib/profile/stats-visibility";
import { formatStatsDate } from "@/lib/stats/export-request";

import { AchievementEmblem } from "./achievement-emblem";

/** Which stats setting decides whether others see an achievement (#32); null = always shown. */
const CATEGORY_KIND: Record<AchievementCategory, StatsKind | null> = {
  quiz: "quiz",
  listening: "listening",
  eggs: null,
  social: null,
  completion: null,
};

/**
 * Hidden achievements (#48) on a profile: every achievement as a tile, earned ones with their
 * name, description and date, the rest as "???". On your own profile (no `ownerName`) you see all
 * of yours; on someone else's the database leaves out what their stats settings hide from you
 * (`profile_achievements`), so those show as "???" too. In the public profile preview (#37)
 * `preview` applies your settings for the pretend visitor. Reads cookies: render inside <Suspense>.
 */
export async function AchievementsSection({
  userId,
  ownerName,
  preview,
}: {
  userId: string;
  ownerName?: string;
  preview?: { visibility: StatsVisibilitySettings; follower: boolean };
}) {
  const [loaded, activeIds] = await Promise.all([
    getProfileAchievements(userId),
    loadActiveAchievementIds(),
  ]);
  // Turned off or deleted in the dev panel = not shown at all (#48).
  const list = activeAchievements(activeIds);
  const own = !ownerName;

  const heading = (
    <h2 id="achievements-heading" className="text-h3 text-foreground">
      Achievements
    </h2>
  );

  if (!loaded) {
    return (
      <section
        id={ACHIEVEMENTS_ANCHOR}
        aria-labelledby="achievements-heading"
        className="flex scroll-mt-24 flex-col gap-5"
      >
        {heading}
        <EmptyState
          as="h3"
          icon={<AlertIcon />}
          title={own ? "Couldn't load your achievements" : "Couldn't load the achievements"}
          description="Something went wrong on our side. Try again in a moment."
        />
      </section>
    );
  }

  const earned = preview
    ? loaded.filter((a) => {
        const kind = CATEGORY_KIND[categoryOf(a)];
        return !kind || visibleToOthers(preview.visibility[kind], preview.follower);
      })
    : loaded;
  const byId = new Map(earned.map((a) => [a.id, a]));
  const count = list.filter((a) => byId.has(a.id)).length;
  const total = list.length;

  const summary = own
    ? count === 0
      ? "None found yet. They stay hidden until you earn them."
      : `${count} of ${total} found. The rest stay hidden until you earn them.`
    : count === 0
      ? `${ownerName} hasn't found any yet, or keeps them to themselves.`
      : `${ownerName} found ${count} of ${total}.`;

  return (
    <section
      id={ACHIEVEMENTS_ANCHOR}
      aria-labelledby="achievements-heading"
      className="flex scroll-mt-24 flex-col gap-5"
    >
      <div className="flex flex-col gap-1">
        {heading}
        <p className="text-muted text-sm">{summary}</p>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((achievement) => {
          const got = byId.get(achievement.id);
          return (
            <li
              key={achievement.id}
              className={cn(
                "flex items-start gap-3 rounded-md border p-4",
                got ? "border-gold-700 bg-surface-raised" : "border-border border-dashed",
              )}
            >
              <AchievementEmblem category={achievement.category} hidden={!got} />
              {got ? (
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 className="font-display text-gold-300 text-sm font-semibold break-words">
                    {achievement.name}
                  </h3>
                  <p className="text-muted text-xs">{achievement.description}</p>
                  <p className="text-subtle text-xs">
                    <time dateTime={got.earnedAt}>{formatStatsDate(new Date(got.earnedAt))}</time>
                  </p>
                </div>
              ) : (
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 className="font-display text-subtle text-sm font-semibold">
                    <span aria-hidden="true">???</span>
                    <span className="sr-only">Hidden achievement</span>
                  </h3>
                  <p className="text-subtle text-xs">Still hidden.</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function categoryOf(achievement: EarnedAchievement): AchievementCategory {
  return achievementInfo(achievement.id)?.category ?? "eggs";
}

export function AchievementsSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status">
      <span className="sr-only">Loading achievements…</span>
      <Skeleton className="h-7 w-40" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    </div>
  );
}
