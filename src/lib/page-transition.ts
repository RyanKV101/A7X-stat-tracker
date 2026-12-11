/**
 * Page transition (#49). Links that open another page tag their navigation with this React
 * transition type, and `PageTransition` (around `<main>`) only animates transitions that carry it.
 * Everything else that runs in a transition (router.refresh, server actions, search typing) swaps
 * the content without an animation.
 */
export const PAGE_TRANSITION_TYPE = "page";

/** CSS class the browser's view transition gets (styles in `globals.css`). */
export const PAGE_TRANSITION_CLASS = "page-fade";

type Href = string | { pathname?: string | null };

/**
 * Whether a link goes to a page rather than somewhere on the current one. Hash and query-only
 * links (`#achievements`, `?q=…`) stay on the page, so they don't fade.
 */
export function opensPage(href: Href): boolean {
  if (typeof href === "string") return !href.startsWith("#") && !href.startsWith("?");
  return Boolean(href.pathname);
}

/**
 * Stores how far the page is scrolled when a link is clicked. The new page opens at the top, so
 * the old page's snapshot is shifted up by this much (`--page-scroll-y` in `globals.css`) and fades
 * out where it was, instead of showing its top part for a moment. A link with `scroll={false}`
 * keeps the scroll position, so nothing moves.
 */
export function rememberPageScroll(keepsScroll: boolean) {
  const offset = keepsScroll ? 0 : -window.scrollY;
  document.documentElement.style.setProperty("--page-scroll-y", `${offset}px`);
}
