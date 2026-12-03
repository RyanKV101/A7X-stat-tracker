import Link from "next/link";
import { connection } from "next/server";

import { AlertIcon, StatsIcon } from "@/components/icons";
import {
  Badge,
  buttonClasses,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Skeleton,
} from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  formatCount,
  formatMinutes,
  hoursHint,
  PRECISION_LABELS,
  type RangeStats,
} from "@/lib/stats/listening-stats";
import { loadListeningStats } from "@/lib/stats/load-listening-stats";

/**
 * Listening stats on the profile (#17, real numbers since #24): lifetime minutes, plays, top song
 * and top album, with a link to /stats for the ranges and full lists. Without plays it points to
 * the stats page to unlock them. Reads cookies, so render it inside <Suspense>.
 */
export async function ListeningStatsPreview({ userId }: { userId: string }) {
  await connection();
  let stats: RangeStats | null = null;
  let failed = false;
  try {
    const supabase = await createClient();
    stats = (await loadListeningStats(supabase, userId, new Date(), ["lifetime"])).lifetime ?? null;
  } catch {
    failed = true;
  }
  const hasPlays = stats !== null && (stats.plays > 0 || stats.msPlayed > 0);

  return (
    <section aria-labelledby="listening-stats-heading">
      <Card>
        <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-3">
          <h2 id="listening-stats-heading" className="text-h3 text-foreground">
            Listening stats
          </h2>
          {hasPlays && (
            <Link
              href="/stats"
              className="text-gold-300 hover:text-gold-200 text-sm underline underline-offset-4"
            >
              See all your stats
            </Link>
          )}
        </CardHeader>
        <CardContent>
          {failed ? (
            <EmptyState
              as="h3"
              icon={<AlertIcon />}
              title="Couldn't load your listening stats"
              description="Something went wrong on our side. Try again in a moment."
            />
          ) : !stats || !hasPlays ? (
            <EmptyState
              as="h3"
              icon={<StatsIcon />}
              title="No listening data yet"
              description="Upload your Spotify streaming history or connect ListenBrainz to see your minutes, top songs and your listener title here."
              action={
                <Link href="/stats" className={buttonClasses({ variant: "outline" })}>
                  Unlock your stats
                </Link>
              }
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-muted text-sm">Lifetime</p>
                {stats.precision && (
                  <Badge variant={stats.precision === "exact" ? "success" : "outline"}>
                    {PRECISION_LABELS[stats.precision]}
                  </Badge>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile
                  label="Minutes"
                  value={formatMinutes(stats)}
                  hint={hoursHint(stats.msPlayed) ?? undefined}
                />
                <Tile label="Plays" value={formatCount(stats.plays)} />
                {stats.songs[0] && <Tile label="Top song" value={stats.songs[0].title} text />}
                {stats.albums[0] && <Tile label="Top album" value={stats.albums[0].title} text />}
              </dl>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function Tile({
  label,
  value,
  hint,
  text = false,
}: {
  label: string;
  value: string;
  hint?: string;
  text?: boolean;
}) {
  return (
    <div className="border-border bg-surface-raised flex min-w-0 flex-col gap-1 rounded-md border p-4">
      <dt className="text-eyebrow text-subtle font-semibold uppercase">{label}</dt>
      <dd
        className={
          text
            ? "text-foreground line-clamp-2 font-semibold break-words"
            : "font-display text-gold-300 text-2xl font-semibold tabular-nums"
        }
      >
        {value}
      </dd>
      {hint && <dd className="text-muted text-xs">{hint}</dd>}
    </div>
  );
}

/** Same shape as the card, shown while it loads. */
export function ListeningStatsPreviewSkeleton() {
  return (
    <div
      className="border-border bg-surface flex flex-col gap-6 rounded-lg border p-6"
      role="status"
    >
      <span className="sr-only">Loading your listening stats…</span>
      <Skeleton className="h-7 w-44" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    </div>
  );
}
