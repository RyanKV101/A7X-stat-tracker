"use client";

import { useEffect } from "react";

import {
  amsterdamDay,
  isTributeDay,
  REMEMBRANCE_ATTRIBUTE,
  REMEMBRANCE_EVENT,
  THEME_ATTRIBUTE,
  VIGIL_STORAGE_KEY,
} from "@/lib/dates-that-matter";

/**
 * On 28 December (Amsterdam time) marks `<html>` with `REMEMBRANCE_ATTRIBUTE`, so the embers burn
 * calmer on every page (#47). Checked in the browser, so the pages around it stay static. Renders
 * nothing; only mounted while the anniversaries switch is on (`RemembranceGate`).
 */
export function RemembranceDay() {
  useEffect(() => {
    if (!isTributeDay(amsterdamDay(new Date()))) return;
    const root = document.documentElement;
    root.setAttribute(REMEMBRANCE_ATTRIBUTE, "");
    window.dispatchEvent(new Event(REMEMBRANCE_EVENT));
    return () => {
      root.removeAttribute(REMEMBRANCE_ATTRIBUTE);
      window.dispatchEvent(new Event(REMEMBRANCE_EVENT));
    };
  }, []);

  return null;
}

/** Takes the vigil theme off (anniversaries switched off in the dev panel). Renders nothing. */
export function VigilThemeOff() {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.hasAttribute(THEME_ATTRIBUTE)) return;
    root.removeAttribute(THEME_ATTRIBUTE);
    try {
      localStorage.removeItem(VIGIL_STORAGE_KEY);
    } catch {
      // Nothing stored then.
    }
    window.dispatchEvent(new Event(REMEMBRANCE_EVENT));
  }, []);

  return null;
}
