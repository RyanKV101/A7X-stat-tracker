"use client";

import NextLink from "next/link";
import type { ComponentProps, MouseEvent } from "react";

import { opensPage, PAGE_TRANSITION_TYPE, rememberPageScroll } from "@/lib/page-transition";

const PAGE_TYPES = [PAGE_TRANSITION_TYPE];

/**
 * `next/link` with the page transition (#49): a link to another page tags its navigation, so the
 * content crossfades (see `PageTransition`). Use this instead of `next/link` (ESLint enforces it).
 * Pass `transitionTypes` to override.
 */
export default function Link({
  transitionTypes,
  onClick,
  ...props
}: ComponentProps<typeof NextLink>) {
  const types = transitionTypes ?? (opensPage(props.href) ? PAGE_TYPES : undefined);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (types) rememberPageScroll(props.scroll === false);
  }

  return <NextLink {...props} onClick={handleClick} transitionTypes={types} />;
}
