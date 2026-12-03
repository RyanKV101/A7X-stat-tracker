import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  LISTENER_TIER_COUNT,
  nextTierHint,
  tierNumeral,
  tierStyle,
  type ListenerTitle,
  type TierStyle,
} from "@/lib/stats/listener-title";
import { formatCount, LISTENING_RANGE_LABELS } from "@/lib/stats/listening-stats";

/**
 * Listener title UI (#26). No hooks, so it renders on the server (profile header) and inside the
 * client stats tabs alike. The emblem is a plain shield with the tier's Roman numeral (no band
 * artwork); its colour climbs from bone (I-II) via crimson (III-IV) to gold (V-VI) and glowing
 * gold (VII-VIII).
 */

const EMBLEM_STYLES: Record<TierStyle, { shield: string; numeral: string }> = {
  bone: { shield: "fill-ink-800 stroke-bone-400", numeral: "fill-bone-300" },
  crimson: { shield: "fill-crimson-900 stroke-crimson-500", numeral: "fill-crimson-300" },
  gold: { shield: "fill-gold-900 stroke-gold-500", numeral: "fill-gold-300" },
  royal: { shield: "fill-crimson-900 stroke-gold-400", numeral: "fill-gold-200" },
};

const EMPTY_EMBLEM = { shield: "fill-transparent stroke-ink-600", numeral: "fill-ink-600" };

export function ListenerTitleEmblem({
  level,
  className,
}: {
  /** Null = not earned yet (dashed outline, no numeral). */
  level: number | null;
  className?: string;
}) {
  const style = level ? EMBLEM_STYLES[tierStyle(level)] : EMPTY_EMBLEM;
  const royal = level !== null && tierStyle(level) === "royal";
  return (
    <svg
      viewBox="0 0 48 56"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", royal && "drop-shadow-[0_0_10px_rgba(214,180,86,0.45)]", className)}
    >
      <path
        d="M24 3 44 10v16c0 13.5-8.6 22.6-20 27C12.6 48.6 4 39.5 4 26V10L24 3Z"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeDasharray={level ? undefined : "4 3"}
        className={style.shield}
      />
      {royal && (
        <path
          d="M24 8.5 39 14v12c0 10.5-6.4 17.8-15 21.5C15.4 43.8 9 36.5 9 26V14l15-5.5Z"
          fill="none"
          strokeWidth="1"
          className="stroke-gold-600"
        />
      )}
      {level && (
        <text
          x="24"
          y="31"
          textAnchor="middle"
          dominantBaseline="middle"
          className={cn("font-display font-semibold", style.numeral)}
          fontSize={level >= 7 ? 13 : 15}
        >
          {tierNumeral(level)}
        </text>
      )}
    </svg>
  );
}

/** Compact title for the profile header: emblem + title (or "Not earned yet"). */
export function ListenerTitleBadge({ title }: { title: ListenerTitle }) {
  if (!title.tier) {
    return (
      <span className="inline-flex items-center gap-2">
        <ListenerTitleEmblem level={null} className="h-6 w-5" />
        <Badge variant="outline">Not earned yet</Badge>
      </span>
    );
  }
  const variant = title.tier.level >= 5 ? "gold" : title.tier.level >= 3 ? "crimson" : "default";
  return (
    <span className="inline-flex items-center gap-2">
      <ListenerTitleEmblem level={title.tier.level} className="h-7 w-6" />
      <Badge variant={variant}>{title.tier.title}</Badge>
      <span className="sr-only">
        (tier {title.tier.level} of {LISTENER_TIER_COUNT})
      </span>
    </span>
  );
}

/**
 * Title card on /stats for one range: emblem, title, tier n of 8, progress to the next title.
 * Lives inside the range tabs, so it changes with the selected range.
 */
export function ListenerTitleCard({ title }: { title: ListenerTitle }) {
  const { tier } = title;
  const hint = nextTierHint(title);
  const percent = Math.round(title.progress * 100);
  const headingId = `listener-title-${title.range}`;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex flex-col gap-4 rounded-md border p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5",
        tier && tier.level >= 7
          ? "border-gold-700 bg-gold-900/40"
          : "border-border bg-surface-raised/60",
      )}
    >
      <ListenerTitleEmblem
        level={tier?.level ?? null}
        className="h-16 w-14 sm:h-20 sm:w-[4.3rem]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-eyebrow text-gold-400 font-semibold uppercase">
          Listener title · {LISTENING_RANGE_LABELS[title.range]}
        </p>
        <h3
          id={headingId}
          className={cn(
            "font-display text-xl font-semibold break-words sm:text-2xl",
            tier ? "text-foreground" : "text-muted",
          )}
        >
          {tier ? tier.title : "Not earned yet"}
        </h3>
        <p className="text-muted text-sm">
          {tier
            ? `Tier ${tier.level} of ${LISTENER_TIER_COUNT} · ${formatCount(title.minutes)} minutes`
            : `${formatCount(title.minutes)} minutes so far`}
        </p>
        {hint ? (
          <div className="mt-2 flex flex-col gap-1.5">
            <div
              aria-hidden="true"
              className="bg-ink-700 h-1.5 w-full max-w-md overflow-hidden rounded-full"
            >
              <div
                className="from-crimson-600 to-gold-400 h-full rounded-full bg-linear-to-r"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-subtle text-xs">{hint}</p>
          </div>
        ) : (
          <p className="text-gold-300 mt-1 text-xs font-medium">Top title reached. All hail.</p>
        )}
      </div>
    </section>
  );
}
