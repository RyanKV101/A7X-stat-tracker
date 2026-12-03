"use client";

import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/cn";

/** How long the "going out" animation runs (keep in sync with `.fire-*` in globals.css). */
const EXTINGUISH_MS = 1300;

type FireState = "on" | "out" | undefined;

/**
 * Hover/focus fire for a link (#ember-background): spread the returned props on the element
 * that wraps one or more `FireText`s. Mouse/pen hover or keyboard focus sets it alight
 * (`data-fire="on"`); leaving puts it out (`"out"`, smoke + ash) and then back to normal.
 * Touch taps don't ignite (they navigate straight away).
 */
export function useIgnite() {
  const [fire, setFire] = useState<FireState>(undefined);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const ignite = useCallback(() => {
    window.clearTimeout(timer.current);
    setFire("on");
  }, []);

  const douse = useCallback(() => {
    setFire((current) => (current === "on" ? "out" : current));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => setFire((current) => (current === "out" ? undefined : current)),
      EXTINGUISH_MS,
    );
  }, []);

  return {
    "data-fire": fire,
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== "touch") ignite();
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType !== "touch") douse();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(":focus-visible")) ignite();
    },
    onBlur: douse,
  };
}

/**
 * Text that can burn. Renders the normal text plus a hidden fire copy on top of it, sparks and
 * smoke wisps; what shows depends on the nearest `data-fire` from `useIgnite`. `className` sets
 * the typography (shared by both copies), `baseClassName` the normal colour.
 */
export function FireText({
  children,
  className,
  baseClassName,
}: {
  children: ReactNode;
  className?: string;
  baseClassName?: string;
}) {
  return (
    <span className={cn("fire", className)}>
      <span className={cn("fire-base", baseClassName)}>{children}</span>
      <span className="fire-flame" aria-hidden="true">
        {children}
      </span>
      <span className="fire-sparks" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="fire-smoke" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}
