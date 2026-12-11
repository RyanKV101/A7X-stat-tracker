import { deleteAchievement, setAchievementActive } from "@/app/dev/achievement-actions";
import { AchievementEmblem } from "@/components/achievements/achievement-emblem";
import { AlertIcon } from "@/components/icons";
import { Badge, Card, EmptyState } from "@/components/ui";
import { achievementInfo, type AchievementCategory } from "@/lib/achievements/achievements";
import { requireDev } from "@/lib/dev/access";
import { listDevAchievements } from "@/lib/dev/achievements";

import { DevActionButton } from "./dev-action";

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  quiz: "Quiz",
  listening: "Listening",
  eggs: "Easter egg",
  social: "Social",
  completion: "Completion",
};

function users(count: number): string {
  return count === 1 ? "1 user" : `${count.toLocaleString("en-US")} users`;
}

/**
 * `/dev/achievements` (#48, owner + devs; mods get a 404): every achievement with how many users
 * earned it. Turn one off (hidden everywhere, not awarded, not counted for the completion badges;
 * earned ones are kept) or delete it for good. New achievements are added in code + a migration.
 * Render inside the panel gate.
 */
export async function DevAchievementsPage() {
  await requireDev();
  const achievements = await listDevAchievements();

  return (
    <section aria-labelledby="achievements-heading" className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 id="achievements-heading" className="text-h3 text-foreground">
          Achievements
        </h2>
        <p className="text-muted max-w-2xl text-sm">
          Turn an achievement off to hide it everywhere: nobody can earn it and it doesn&apos;t
          count for the completion badges, but what people earned is kept for when you turn it back
          on. Deleting takes it away from everyone for good. New achievements are added in the code
          (with a migration); adding one, or turning one back on, takes the completion badges away
          from everyone who doesn&apos;t have it yet. Every change is written to the audit log.
        </p>
      </div>

      {!achievements ? (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the achievements"
          description="Something went wrong on our side. Try again in a moment."
        />
      ) : achievements.length === 0 ? (
        <EmptyState
          icon={<AlertIcon />}
          title="No achievements"
          description="There are no achievements in the database."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {achievements.map((achievement) => {
            const info = achievementInfo(achievement.id);
            const name = info?.name ?? achievement.id;
            return (
              <li key={achievement.id}>
                <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
                  <AchievementEmblem
                    category={achievement.category}
                    hidden={!achievement.active}
                    className="size-10"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="text-foreground flex flex-wrap items-center gap-2 font-semibold">
                      {name}
                      <Badge variant={achievement.active ? "success" : "crimson"}>
                        {achievement.active ? "On" : "Off"}
                      </Badge>
                      <Badge variant="outline">{CATEGORY_LABELS[achievement.category]}</Badge>
                    </p>
                    {info ? (
                      <p className="text-muted text-sm">{info.description}</p>
                    ) : (
                      <p className="text-muted text-sm">
                        Not in the code (yet): it has no name or description and won&apos;t show on
                        profiles.
                      </p>
                    )}
                    <p className="text-subtle text-xs">
                      <code>{achievement.id}</code> · earned by {users(achievement.earnedCount)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-start gap-3">
                    <DevActionButton
                      key={`${achievement.id}-${achievement.active}`}
                      action={setAchievementActive.bind(null, achievement.id, !achievement.active)}
                      variant={achievement.active ? "outline" : "primary"}
                      confirm={
                        achievement.active
                          ? {
                              title: `Turn off "${name}"?`,
                              description:
                                "It disappears from every profile and nobody can earn it until you turn it back on. What people earned is kept.",
                              confirmLabel: "Turn off",
                              danger: true,
                            }
                          : {
                              title: `Turn "${name}" back on?`,
                              description:
                                "It shows on profiles again. Everyone who doesn't have it loses the completion badges until they earn it.",
                              confirmLabel: "Turn on",
                            }
                      }
                    >
                      {achievement.active ? "Turn off" : "Turn on"}
                    </DevActionButton>
                    <DevActionButton
                      action={deleteAchievement.bind(null, achievement.id)}
                      variant="danger"
                      confirm={{
                        title: `Delete "${name}" for good?`,
                        description: `It's taken away from ${users(achievement.earnedCount)} and can only come back with a migration. Turning it off is the undoable option.`,
                        confirmLabel: "Delete for good",
                        danger: true,
                      }}
                    >
                      Delete
                    </DevActionButton>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
