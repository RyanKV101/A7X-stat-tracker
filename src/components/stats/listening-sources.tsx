import Link from "@/components/link";

import { cn } from "@/lib/cn";
import type { Precision } from "@/lib/stats/listening";

const linkClasses = "text-muted hover:text-gold-300 underline underline-offset-4";

/**
 * Attribution under listening stats (#28): which sources the numbers come from, that song info and
 * covers come from Spotify, and a link to the privacy page. `own` = false on someone else's
 * profile (#30): "their" instead of "your".
 */
export function ListeningSources({
  spotify,
  listenBrainz,
  own = true,
  className,
}: {
  spotify: boolean;
  listenBrainz: boolean;
  own?: boolean;
  className?: string;
}) {
  return (
    <p className={cn("text-subtle text-xs", className)}>
      {sourcesSentence(spotify, listenBrainz, own ? "your" : "their")} Song info and cover art from
      Spotify.{" "}
      <Link href="/privacy#credits" className={linkClasses}>
        Credits
      </Link>{" "}
      ·{" "}
      <Link href="/privacy" className={linkClasses}>
        Privacy
      </Link>
    </p>
  );
}

function sourcesSentence(spotify: boolean, listenBrainz: boolean, whose: string): string {
  if (spotify && listenBrainz) {
    return `Counted from ${whose} Spotify streaming history and ${whose} listens on ListenBrainz (a MetaBrainz Foundation project).`;
  }
  if (listenBrainz) {
    return `Counted from ${whose} listens on ListenBrainz (a MetaBrainz Foundation project).`;
  }
  return `Counted from ${whose} Spotify streaming history.`;
}

/** Which sources a range's numbers came from, judged by its precision (exact = file only). */
export function sourcesOfPrecision(precision: Precision | null) {
  return {
    spotify: precision !== "estimate",
    listenBrainz: precision === "estimate" || precision === "mixed",
  };
}
