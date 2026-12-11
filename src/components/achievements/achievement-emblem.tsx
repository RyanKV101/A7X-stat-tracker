import { cn } from "@/lib/cn";
import type { AchievementCategory } from "@/lib/achievements/achievements";

/** Fill, rim and glyph colour per category. Hidden ones are a dashed outline with a "?". */
const STYLES: Record<AchievementCategory, { fill: string; rim: string; glyph: string }> = {
  quiz: { fill: "fill-gold-900", rim: "stroke-gold-400", glyph: "stroke-gold-300" },
  listening: { fill: "fill-crimson-900", rim: "stroke-crimson-400", glyph: "stroke-crimson-300" },
  eggs: { fill: "fill-ink-900", rim: "stroke-bone-300", glyph: "stroke-gold-300" },
  social: { fill: "fill-crimson-900", rim: "stroke-gold-400", glyph: "stroke-gold-300" },
  completion: { fill: "fill-gold-700", rim: "stroke-gold-300", glyph: "stroke-gold-200" },
};

/** Glyphs drawn in a 40×40 box, inside the seal. Our own simple shapes, no band artwork. */
function Glyph({ category, className }: { category: AchievementCategory; className: string }) {
  const common = {
    className,
    fill: "none",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (category) {
    case "quiz":
      // A tick.
      return <path {...common} d="M13 25l4 4 10-11" />;
    case "listening":
      // A note.
      return (
        <>
          <path {...common} d="M18 26V14l9-2v11" />
          <circle {...common} cx="16" cy="26" r="2.5" />
          <circle {...common} cx="25" cy="23" r="2.5" />
        </>
      );
    case "social":
      // Two linked rings.
      return (
        <>
          <circle {...common} cx="17" cy="20" r="5" />
          <circle {...common} cx="23" cy="20" r="5" />
        </>
      );
    case "completion":
      // A crown of three points.
      return <path {...common} d="M12 26l-1-11 5 5 4-7 4 7 5-5-1 11z" />;
    case "eggs":
      // A spark.
      return <path {...common} d="M20 11v18M11 20h18M14 14l12 12M26 14L14 26" />;
  }
}

/**
 * The seal of an achievement (#48): an eight-cornered badge with a glyph per category. Decorative
 * (`aria-hidden`); the name next to it says what it is.
 */
export function AchievementEmblem({
  category,
  hidden = false,
  className,
}: {
  category: AchievementCategory;
  hidden?: boolean;
  className?: string;
}) {
  const style = STYLES[category];
  const seal = "M14 4h12l10 10v12L26 36H14L4 26V14z";
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={cn("size-12 shrink-0", className)}>
      {hidden ? (
        <>
          <path
            d={seal}
            className="fill-surface stroke-border-strong"
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />
          <text
            x="20"
            y="26"
            textAnchor="middle"
            className="fill-subtle font-display"
            fontSize="16"
            fontWeight={700}
          >
            ?
          </text>
        </>
      ) : (
        <>
          <path d={seal} className={cn(style.fill, style.rim)} strokeWidth={1.5} />
          <path
            d="M15 7h10l8 8v10l-8 8H15l-8-8V15z"
            className={cn("fill-none", style.rim)}
            strokeWidth={0.75}
            opacity={0.5}
          />
          <Glyph category={category} className={style.glyph} />
        </>
      )}
    </svg>
  );
}
