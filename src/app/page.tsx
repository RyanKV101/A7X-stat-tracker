import Link from "@/components/link";
import { Suspense } from "react";

import { DatesThatMatter } from "@/components/dates/dates-that-matter";
import { ArrowRightIcon } from "@/components/icons";
import { Container } from "@/components/layout/container";
import { cn } from "@/lib/cn";

/** Smaller sections under the Songs block. */
const sideSections = [
  {
    href: "/quiz",
    title: "Quiz",
    text: "Find out how well you really know the band.",
    action: "Start the quiz",
  },
  {
    href: "/stats",
    title: "Stats",
    text: "Your own listening stats from Spotify or ListenBrainz.",
    action: "See my stats",
  },
];

/** "Browse the songs →" style link text; the arrow nudges right on hover. */
function ActionLabel({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn("text-gold-300 inline-flex items-center gap-2 font-semibold", className)}>
      {children}
      <ArrowRightIcon className="ease-out-soft size-4.5 transition-transform duration-200 group-hover:translate-x-1" />
    </span>
  );
}

/**
 * Home (#44, option B "editorial split"): title on the left, Songs as the
 * one big block on the right with Quiz and Stats as text sections under it.
 * One entry per section, no icon cards, no glow. On dates that matter (#47) the tribute or an
 * album anniversary appears under the title.
 */
export default function Home() {
  return (
    <Container className="grid gap-12 py-16 sm:py-24 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-18 lg:py-28">
      <div className="flex flex-col gap-5 lg:pt-2">
        <p className="text-eyebrow text-gold-400 font-semibold uppercase">For the fans</p>
        <h1 className="text-h1 sm:text-display text-gold-300">A7X Stat Tracker</h1>
        <div aria-hidden="true" className="bg-gold-600 h-px w-16" />
        <p className="text-muted text-lg">Songs, a quiz and your own listening stats.</p>
        <Suspense fallback={null}>
          <DatesThatMatter page="home" className="mt-4" />
        </Suspense>
      </div>

      <div className="flex flex-col gap-10">
        <Link
          href="/songs"
          className="group border-border bg-surface ease-out-soft hover:border-gold-700 hover:bg-surface-raised flex flex-col gap-3.5 rounded-xs border p-7 transition-colors duration-200 sm:p-11"
        >
          <span className="text-eyebrow text-gold-400 font-semibold uppercase">
            The discography
          </span>
          <span className="font-display text-h1 sm:text-display text-foreground font-semibold">
            Songs
          </span>
          <span className="text-muted max-w-md">
            Every album, every song as a card. Filter, search and sort.
          </span>
          <ActionLabel className="font-display mt-3 text-sm tracking-wider">
            Browse the songs
          </ActionLabel>
        </Link>

        <ul className="grid gap-10 sm:grid-cols-2">
          {sideSections.map(({ href, title, text, action }) => (
            <li key={href}>
              <Link
                href={href}
                className="group border-border ease-out-soft hover:border-gold-700 flex h-full flex-col gap-2.5 border-t pt-5 transition-colors duration-200"
              >
                <h2 className="text-h2 text-foreground group-hover:text-gold-300 transition-colors">
                  {title}
                </h2>
                <p className="text-muted text-[0.9375rem]">{text}</p>
                <ActionLabel className="mt-1.5 text-sm">{action}</ActionLabel>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Container>
  );
}
