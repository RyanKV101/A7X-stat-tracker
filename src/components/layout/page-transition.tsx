"use client";

import { ViewTransition, type ReactNode } from "react";

import { PAGE_TRANSITION_CLASS, PAGE_TRANSITION_TYPE } from "@/lib/page-transition";

const UPDATE = { [PAGE_TRANSITION_TYPE]: PAGE_TRANSITION_CLASS, default: "none" };

/**
 * Crossfades the page content (`<main>`) when a link opens another page (#49). Uses React's
 * `<ViewTransition>`, so it only runs where the browser has View Transitions; elsewhere the page
 * switches instantly. Only navigations tagged by our `Link` animate; header, footer and embers stay
 * live. Timing and reduced motion are in `globals.css` (`page-fade`).
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition default="none" update={UPDATE}>
      {children}
    </ViewTransition>
  );
}
