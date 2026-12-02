import type { ReactNode } from "react";

import { ExternalLinkIcon } from "@/components/icons";

/** Link to another site, opened in a new tab (announced to screen readers). */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-gold-300 hover:text-gold-200 inline-flex items-center gap-1 font-medium underline underline-offset-4"
    >
      {children}
      <ExternalLinkIcon className="size-3.5 shrink-0" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
