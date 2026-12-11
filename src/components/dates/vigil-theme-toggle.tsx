"use client";

import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui";
import {
  amsterdamDay,
  isoDay,
  REMEMBRANCE_EVENT,
  THEME_ATTRIBUTE,
  VIGIL_STORAGE_KEY,
  VIGIL_THEME,
} from "@/lib/dates-that-matter";

function subscribe(onChange: () => void) {
  window.addEventListener(REMEMBRANCE_EVENT, onChange);
  return () => window.removeEventListener(REMEMBRANCE_EVENT, onChange);
}

function isOn(): boolean {
  return document.documentElement.getAttribute(THEME_ATTRIBUTE) === VIGIL_THEME;
}

/**
 * Button under the 28 December tribute (#47): switches the whole site to the "Vigil" theme
 * (silver and violet instead of gold and crimson, silver embers) for this browser, until the day
 * ends. `VIGIL_THEME_SCRIPT` in the root layout applies it again on every page load that day.
 */
export function VigilThemeToggle() {
  const on = useSyncExternalStore(subscribe, isOn, () => false);

  function toggle() {
    const root = document.documentElement;
    try {
      if (on) localStorage.removeItem(VIGIL_STORAGE_KEY);
      else localStorage.setItem(VIGIL_STORAGE_KEY, isoDay(amsterdamDay(new Date())));
    } catch {
      // Storage blocked: the theme still applies to this page.
    }
    if (on) root.removeAttribute(THEME_ATTRIBUTE);
    else root.setAttribute(THEME_ATTRIBUTE, VIGIL_THEME);
    window.dispatchEvent(new Event(REMEMBRANCE_EVENT));
  }

  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      <Button variant="outline" size="sm" onClick={toggle}>
        {on ? "Back to the usual colours" : "Light the vigil"}
      </Button>
      <p className="text-subtle text-xs">
        {on
          ? "The site wears silver for him until midnight."
          : "Turns the whole site silver for him, just for today."}
      </p>
    </div>
  );
}
