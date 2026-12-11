import Link from "@/components/link";

import { AlertIcon, QuizIcon } from "@/components/icons";
import {
  buttonClasses,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Skeleton,
} from "@/components/ui";
import { accuracy, getQuizStats, QUIZ_DIFFICULTIES } from "@/lib/quiz/stats";

const DIFFICULTY_LABELS = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

function formatPercent(value: number | null): string {
  return value === null ? "–" : `${value}%`;
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/** One headline number. */
function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-border bg-surface-raised flex flex-col gap-1 rounded-md border p-4">
      <dt className="text-eyebrow text-subtle font-semibold uppercase">{label}</dt>
      <dd className="font-display text-gold-300 text-2xl font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-muted text-xs">{hint}</dd>}
    </div>
  );
}

/**
 * All-time quiz stats for the profile (#14): answered, accuracy overall and per
 * difficulty, best and current streak. With `ownerName` it's someone else's profile (#30): no
 * "Play the quiz" prompts and the copy is about them. Reads cookies, so render it inside <Suspense>.
 */
export async function QuizStatsSection({
  userId,
  ownerName,
}: {
  userId: string;
  ownerName?: string;
}) {
  const stats = await getQuizStats(userId);
  const own = !ownerName;

  // Nothing to show (no answers yet, or the load failed): the empty state stands on its own,
  // see-through like empty listening stats (#40), instead of sitting inside a solid card.
  if (!stats || stats.answered === 0) {
    return (
      <section aria-labelledby="quiz-stats-heading" className="flex flex-col gap-5">
        <h2 id="quiz-stats-heading" className="text-h3 text-foreground">
          Quiz stats
        </h2>
        {!stats ? (
          <EmptyState
            as="h3"
            icon={<AlertIcon />}
            title={own ? "Couldn't load your quiz stats" : "Couldn't load the quiz stats"}
            description="Something went wrong on our side. Try again in a moment."
          />
        ) : own ? (
          <EmptyState
            as="h3"
            icon={<QuizIcon />}
            title="No answers yet"
            description="Play the quiz while logged in and your score, accuracy and streaks show up here."
            action={
              <Link href="/quiz" className={buttonClasses()}>
                Play the quiz
              </Link>
            }
          />
        ) : (
          <EmptyState
            as="h3"
            icon={<QuizIcon />}
            title="No answers yet"
            description={`${ownerName} hasn't answered any quiz questions yet.`}
          />
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="quiz-stats-heading">
      <Card>
        <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-3">
          <h2 id="quiz-stats-heading" className="text-h3 text-foreground">
            Quiz stats
          </h2>
          {own && (
            <Link
              href="/quiz"
              className="text-gold-300 hover:text-gold-200 text-sm underline underline-offset-4"
            >
              Play the quiz
            </Link>
          )}
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-8">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile
                label="Answered"
                value={formatCount(stats.answered)}
                hint={`${formatCount(stats.correct)} correct`}
              />
              <StatTile label="Accuracy" value={formatPercent(accuracy(stats))} />
              <StatTile label="Best streak" value={formatCount(stats.bestStreak)} />
              <StatTile label="Current streak" value={formatCount(stats.currentStreak)} />
            </dl>

            <div className="flex flex-col gap-4">
              <h3 className="text-eyebrow text-gold-400 font-semibold uppercase">
                Accuracy per difficulty
              </h3>
              <dl className="flex flex-col gap-4">
                {QUIZ_DIFFICULTIES.map((difficulty) => {
                  const row = stats.perDifficulty[difficulty];
                  const percent = accuracy(row);
                  return (
                    <div
                      key={difficulty}
                      className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2 text-sm"
                    >
                      <dt className="text-foreground font-semibold">
                        {DIFFICULTY_LABELS[difficulty]}
                      </dt>
                      <dd className="text-muted tabular-nums">
                        {row.answered === 0 ? (
                          "Not played yet"
                        ) : (
                          <>
                            <span className="text-foreground font-semibold">
                              {formatPercent(percent)}
                            </span>{" "}
                            · {formatCount(row.correct)}/{formatCount(row.answered)} correct
                          </>
                        )}
                      </dd>
                      <dd
                        aria-hidden="true"
                        className="bg-surface-raised border-border col-span-2 h-2 overflow-hidden rounded-full border"
                      >
                        <div
                          className="from-crimson-600 to-gold-400 h-full rounded-full bg-linear-to-r"
                          style={{ width: `${percent ?? 0}%` }}
                        />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

/** Same shape as the stats card, shown while it loads. */
export function QuizStatsSkeleton() {
  return (
    <div
      className="border-border bg-surface flex flex-col gap-6 rounded-lg border p-6"
      role="status"
    >
      <span className="sr-only">Loading quiz stats…</span>
      <Skeleton className="h-7 w-36" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="flex flex-col gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </div>
    </div>
  );
}
