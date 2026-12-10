import type { ReactNode } from "react";

import { ExternalLinkIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

/**
 * Link to another site, opened in a new tab (announced to screen readers). With
 * `underline={false}` (#40, /privacy) the underline only shows on hover and keyboard focus.
 */
export function ExternalLink({
  href,
  children,
  underline = true,
}: {
  href: string;
  children: ReactNode;
  underline?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "text-gold-300 hover:text-gold-200 inline-flex items-center gap-1 underline-offset-4",
        underline
          ? "font-medium underline"
          : "font-semibold hover:underline focus-visible:underline",
      )}
    >
      {children}
      <ExternalLinkIcon className="size-3.5 shrink-0" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
