"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import type { ReactNode, SVGProps } from "react";

import { EyeIcon, LockIcon, StatsIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { SETTINGS_SECTIONS, settingsHref, type SettingsSection } from "@/lib/settings";

const ICONS: Record<SettingsSection, (props: SVGProps<SVGSVGElement>) => ReactNode> = {
  security: LockIcon,
  privacy: EyeIcon,
  "listening-data": StatsIcon,
};

/**
 * Sidebar of the account settings (#37). Plain links with `aria-current="page"` (it's navigation
 * between pages, so no ARIA tabs): Tab moves through them and Enter opens one. From `md` up it's
 * a vertical list with a gold bar on the current section; below that the same links form a row of
 * tabs that scrolls sideways when it doesn't fit. `footer` (Log out) only shows in the sidebar:
 * on mobile the main menu already has it.
 */
export function SettingsNav({ footer }: { footer?: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-w-0 flex-col gap-4 md:sticky md:top-24">
      <nav aria-label="Account settings">
        <ul className="border-border -mx-4 flex gap-1 overflow-x-auto border-b px-4 md:mx-0 md:flex-col md:overflow-visible md:border-b-0 md:px-0">
          {SETTINGS_SECTIONS.map((section) => {
            const href = settingsHref(section.slug);
            const active = pathname === href;
            const Icon = ICONS[section.slug];
            return (
              <li key={section.slug} className="shrink-0">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 text-sm font-medium whitespace-nowrap transition-colors",
                    // Mobile: tabs with an underline on the current one.
                    "-mb-px border-b-2 px-3 py-3",
                    // Sidebar: rows with a bar on the left.
                    "md:mb-0 md:rounded-r-sm md:border-b-0 md:border-l-2 md:px-4 md:py-2.5",
                    active
                      ? "border-gold-400 text-gold-200 md:bg-gold-900"
                      : "text-muted hover:text-foreground hover:border-border-strong md:hover:bg-surface-raised border-transparent",
                  )}
                >
                  <Icon
                    className={cn("size-4 shrink-0", active ? "text-gold-300" : "text-subtle")}
                  />
                  <span className="flex flex-col">
                    {section.label}
                    <span className="text-subtle hidden text-xs font-normal md:block">
                      {section.hint}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {footer && <div className="border-border hidden border-t pt-4 md:block">{footer}</div>}
    </div>
  );
}
