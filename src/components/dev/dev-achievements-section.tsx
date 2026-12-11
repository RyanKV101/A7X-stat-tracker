import { AlertIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui";
import { AchievementEmblem } from "@/components/achievements/achievement-emblem";
import { activeAchievements } from "@/lib/achievements/achievements";
import { getProfileAchievements, loadActiveAchievementIds } from "@/lib/achievements/load";
import { formatStatsDateTime } from "@/lib/stats/export-request";

import { DevSection } from "./dev-section";

/**
 * A user's achievements on their dev panel page (#48), all of them whatever their privacy settings
 * (`profile_achievements` returns everything to the team). Read-only. Render inside <Suspense>.
 */
export async function DevAchievementsSection({ userId, name }: { userId: string; name: string }) {
  const [earned, activeIds] = await Promise.all([
    getProfileAchievements(userId),
    loadActiveAchievementIds(),
  ]);
  // Turned-off achievements aren't listed (manage them on /dev/achievements).
  const list = activeAchievements(activeIds);
  const byId = new Map((earned ?? []).map((a) => [a.id, a]));

  return (
    <DevSection
      id="achievements"
      title="Achievements"
      description={`What ${name} has earned so far. Others see them according to the user's stats privacy settings. The easter egg ones are claimed by the browser, so they're for fun, not proof.`}
    >
      {!earned ? (
        <EmptyState
          as="h3"
          icon={<AlertIcon />}
          title="Couldn't load the achievements"
          description="Something went wrong on our side. Please try again in a moment."
        />
      ) : (
        <>
          <p className="text-muted text-sm">
            {list.filter((a) => byId.has(a.id)).length} of {list.length} earned.
          </p>
          <ul className="flex flex-col gap-3">
            {list.map((achievement) => {
              const got = byId.get(achievement.id);
              return (
                <li key={achievement.id} className="flex items-center gap-3">
                  <AchievementEmblem
                    category={achievement.category}
                    hidden={!got}
                    className="size-9"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span
                      className={
                        got ? "text-foreground text-sm font-semibold" : "text-subtle text-sm"
                      }
                    >
                      {achievement.name}
                    </span>
                    <span className="text-subtle text-xs">
                      {got ? (
                        <>
                          Earned{" "}
                          <time dateTime={got.earnedAt}>
                            {formatStatsDateTime(new Date(got.earnedAt))}
                          </time>
                        </>
                      ) : (
                        "Not earned yet"
                      )}{" "}
                      · {achievement.description}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </DevSection>
  );
}
