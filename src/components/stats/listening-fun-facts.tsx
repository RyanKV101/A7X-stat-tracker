import type { ReactNode } from "react";

import { AlertIcon } from "@/components/icons";
import { formatStatsDateTime } from "@/lib/stats/export-request";
import {
  formatFactDay,
  formatFactDayRange,
  formatHourRange,
  formatShare,
  WEEKDAY_NAMES,
  type FunFacts,
} from "@/lib/stats/fun-facts";
import { formatCount, type ListeningRange } from "@/lib/stats/listening-stats";

/**
 * Fun facts for one range on /stats (#25): favourite hour and weekday (with a small decorative
 * bar strip), longest daily streak, first play (first ever on lifetime), most replays of one song
 * in a day and the most skipped song (Spotify file only). `facts` is null when they couldn't be
 * loaded; the rest of the stats still show. Rendered inside the range tabs, so it follows the
 * selected range. With `ownerName` (#30) the copy is about someone else instead of "you".
 */
export function ListeningFunFacts({
  facts,
  range,
  ownerName,
}: {
  facts: FunFacts | null;
  range: ListeningRange;
  ownerName?: string;
}) {
  const headingId = `fun-facts-${range}-heading`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h3 id={headingId} className="text-eyebrow text-gold-400 font-semibold uppercase">
        Fun facts
      </h3>
      {facts ? (
        <FactGrid facts={facts} range={range} own={!ownerName} />
      ) : (
        <p className="border-border bg-surface-raised/60 text-muted flex items-center gap-2 rounded-md border p-4 text-sm">
          <AlertIcon className="text-crimson-300 size-4 shrink-0" />
          {ownerName
            ? "Couldn't load the fun facts. The other stats are fine; try again in a moment."
            : "Couldn't load your fun facts. Your other stats are fine; try again in a moment."}
        </p>
      )}
    </section>
  );
}

function FactGrid({
  facts,
  range,
  own,
}: {
  facts: FunFacts;
  range: ListeningRange;
  /** Your own stats ("your plays") or someone else's (#30). */
  own: boolean;
}) {
  const { countedPlays, favouriteHour, favouriteWeekday, streak, firstPlay, replay, skips } = facts;
  const share = (plays: number) => {
    const percent = formatShare(plays, countedPlays);
    return `${formatCount(plays)} ${plural(plays, "play")}${percent ? ` · ${percent} of ${own ? "your" : "all"} plays` : ""}`;
  };

  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Fact
        label="Favourite hour"
        value={favouriteHour ? formatHourRange(favouriteHour.hour) : "Not yet"}
        hint={favouriteHour ? share(favouriteHour.plays) : undefined}
        number={Boolean(favouriteHour)}
      >
        {favouriteHour && <Bars values={facts.hourPlays} peak={favouriteHour.hour} />}
      </Fact>

      <Fact
        label="Favourite day"
        value={favouriteWeekday ? WEEKDAY_NAMES[favouriteWeekday.weekday] : "Not yet"}
        hint={favouriteWeekday ? share(favouriteWeekday.plays) : undefined}
      >
        {favouriteWeekday && <Bars values={facts.weekdayPlays} peak={favouriteWeekday.weekday} />}
      </Fact>

      <Fact
        label="Longest streak"
        value={streak ? `${formatCount(streak.days)} ${plural(streak.days, "day")}` : "Not yet"}
        hint={
          streak
            ? streak.days === 1
              ? `On ${formatFactDay(streak.start)}`
              : formatFactDayRange(streak.start, streak.end)
            : undefined
        }
        number={Boolean(streak)}
      />

      <Fact
        label={
          range !== "lifetime"
            ? "First play in this range"
            : own
              ? "Your first ever play"
              : "First ever play"
        }
        value={firstPlay ? firstPlay.song.title : "Not yet"}
        hint={firstPlay ? formatStatsDateTime(new Date(firstPlay.playedAt)) : undefined}
      />

      <Fact
        label="Most replayed in one day"
        value={replay ? replay.song.title : "No repeats yet"}
        hint={
          replay
            ? `${formatCount(replay.plays)} times on ${formatFactDay(replay.day)}`
            : "No song played twice on the same day in this range."
        }
      />

      <Fact
        label="Most skipped"
        value={
          skips.status === "skipped"
            ? skips.song.title
            : skips.status === "none"
              ? "Nothing skipped"
              : "Unknown"
        }
        hint={
          skips.status === "skipped"
            ? `Skipped ${formatCount(skips.skips)} of ${formatCount(skips.plays)} ${plural(skips.plays, "play")}`
            : skips.status === "none"
              ? own
                ? "You never skipped a song in this range. Respect."
                : "Never skipped a song in this range. Respect."
              : "Only a Spotify file records skips, and it has no plays in this range."
        }
      />
    </dl>
  );
}

function plural(count: number, word: string): string {
  return count === 1 ? word : `${word}s`;
}

function Fact({
  label,
  value,
  hint,
  number = false,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  /** A short number-like value (hour range, days): bigger, gold. */
  number?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="border-border bg-surface-raised flex min-w-0 flex-col gap-1 rounded-md border p-4">
      <dt className="text-eyebrow text-subtle font-semibold uppercase">{label}</dt>
      <dd
        className={
          number
            ? "font-display text-gold-300 text-xl font-semibold tabular-nums"
            : "text-foreground line-clamp-2 font-semibold break-words"
        }
      >
        {value}
      </dd>
      {hint && <dd className="text-muted text-xs">{hint}</dd>}
      {children && <dd className="mt-auto pt-3">{children}</dd>}
    </div>
  );
}

/** Decorative bar strip (the text above says the same), the favourite bar in gold. */
function Bars({ values, peak }: { values: readonly number[]; peak: number }) {
  const max = Math.max(...values, 1);
  return (
    <div aria-hidden="true" className="flex h-8 items-end gap-px">
      {values.map((value, index) => (
        <span
          key={index}
          className={`min-h-px flex-1 rounded-t-xs ${index === peak ? "bg-gold-400" : "bg-crimson-700"}`}
          style={{ height: `${Math.max(value > 0 ? 8 : 3, (value / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}
