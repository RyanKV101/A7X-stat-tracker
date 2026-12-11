"use client";

import Link from "@/components/link";

import { cn } from "@/lib/cn";

import { FireText, useIgnite } from "./fire-text";

/**
 * Text-only site name. No band logo or Deathbat (see README -> Theme). With `ignite` (header) it
 * catches fire on hover/focus and burns out when you leave.
 */
export function Wordmark({ className, ignite = false }: { className?: string; ignite?: boolean }) {
  const fire = useIgnite();
  const classes = cn(
    "font-display group flex items-baseline gap-2 rounded-xs font-bold",
    className,
  );

  if (!ignite) {
    return (
      <Link href="/" className={classes}>
        <span className="text-gold-gradient text-xl tracking-wider">A7X</span>
        <span className="text-foreground group-hover:text-gold-200 text-sm tracking-[0.2em] uppercase transition-colors">
          Stat Tracker
        </span>
      </Link>
    );
  }

  return (
    <Link href="/" className={classes} {...fire}>
      <FireText className="text-xl tracking-wider" baseClassName="text-gold-gradient">
        A7X
      </FireText>
      <FireText className="text-sm tracking-[0.2em] uppercase" baseClassName="text-foreground">
        Stat Tracker
      </FireText>
    </Link>
  );
}
