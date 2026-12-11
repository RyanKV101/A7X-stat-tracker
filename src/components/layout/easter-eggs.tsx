"use client";

import { useEffect, useState } from "react";

import { isAchievementEgg, requestAchievementCheck } from "@/lib/achievements/achievements";
import {
  EGG_EVENT,
  EGG_KEY_GAP_MS,
  MAX_EGG_KEYS,
  eggKeyToken,
  matchEasterEgg,
  type EggEffect,
  type EggEventDetail,
} from "@/lib/easter-eggs";

/** Typing here is never a trigger. */
const EDITABLE = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof Element && (target.closest(EDITABLE) !== null || isContentEditable(target))
  );
}

function isContentEditable(element: Element): boolean {
  return element instanceof HTMLElement && element.isContentEditable;
}

/**
 * Listens for the hidden words and codes (`src/lib/easter-eggs.ts`) and plays their effect. The
 * effect is announced three ways: `data-easter-egg` on `<html>` (CSS, e.g. the gold headings), a
 * window event (`EGG_EVENT`, picked up by `EmberBackground`) and, for "nightmare", an overlay
 * rendered here. One effect at a time; a new trigger replaces the running one. Everything is
 * visual only, hidden from screen readers and never takes clicks. With "reduce motion" on, the
 * CSS and the embers show a calm version.
 */
export function EasterEggs() {
  const [active, setActive] = useState<{ effect: EggEffect; run: number } | null>(null);

  useEffect(() => {
    let buffer: string[] = [];
    let lastKeyAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let run = 0;
    const root = document.documentElement;

    const stop = () => {
      delete root.dataset.easterEgg;
      setActive(null);
    };

    const play = (effect: EggEffect, durationMs: number) => {
      clearTimeout(timer);
      run += 1;
      root.dataset.easterEgg = effect;
      root.style.setProperty("--easter-egg-ms", `${durationMs}ms`);
      setActive({ effect, run });
      window.dispatchEvent(
        new CustomEvent<EggEventDetail>(EGG_EVENT, { detail: { effect, durationMs } }),
      );
      timer = setTimeout(stop, durationMs);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isEditable(event.target)) return;
      const token = eggKeyToken(event.key);
      if (!token) return;

      const now = performance.now();
      if (now - lastKeyAt > EGG_KEY_GAP_MS) buffer = [];
      lastKeyAt = now;
      buffer.push(token);
      if (buffer.length > MAX_EGG_KEYS) buffer = buffer.slice(-MAX_EGG_KEYS);

      const egg = matchEasterEgg(buffer);
      if (!egg) return;
      buffer = [];
      play(egg.effect, egg.durationMs);
      // Found eggs count towards achievements (#48) when logged in.
      if (isAchievementEgg(egg.id)) requestAchievementCheck({ scope: "none", egg: egg.id });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(timer);
      delete root.dataset.easterEgg;
    };
  }, []);

  if (active?.effect !== "nightmare") return null;
  // `key` restarts the animation when "nightmare" is typed again while it runs.
  return <div key={active.run} aria-hidden="true" className="easter-nightmare" />;
}
