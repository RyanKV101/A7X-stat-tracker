import Link from "next/link";

import { cn } from "@/lib/cn";
import type { Precision } from "@/lib/stats/listening";

const linkClasses = "text-muted hover:text-gold-300 underline underline-offset-4";

/**
 * Attribution under listening stats (#28): which sources the numbers come from, that song info and
 * covers come from Spotify, and a link to the privacy page.
 */
export function ListeningSources({
  spotify,
  listenBrainz,
  className,
}: {
  spotify: boolean;
  listenBrainz: boolean;
  className?: string;
}) {
  return (
    <p className={cn("text-subtle text-xs", className)}>
      {sourcesSentence(spotify, listenBrainz)} Song info and cover art from Spotify.{" "}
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

function sourcesSentence(spotify: boolean, listenBrainz: boolean): string {
  if (spotify && listenBrainz) {
    return "Counted from your Spotify streaming history and your listens on ListenBrainz (a MetaBrainz Foundation project).";
  }
  if (listenBrainz) {
    return "Counted from your listens on ListenBrainz (a MetaBrainz Foundation project).";
  }
  return "Counted from your Spotify streaming history.";
}

/** Which sources a range's numbers came from, judged by its precision (exact = file only). */
export function sourcesOfPrecision(precision: Precision | null) {
  return {
    spotify: precision !== "estimate",
    listenBrainz: precision === "estimate" || precision === "mixed",
  };
}
