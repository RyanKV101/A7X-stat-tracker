"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode, type SVGProps } from "react";

import {
  AwardIcon,
  ClockIcon,
  MailIcon,
  QuizIcon,
  SettingsIcon,
  SongsIcon,
  StatsIcon,
  TagIcon,
  UserCheckIcon,
  UsersIcon,
} from "@/components/icons";
import { cn } from "@/lib/cn";

const ICONS = {
  users: UsersIcon,
  dashboard: StatsIcon,
  audit: ClockIcon,
  site: SettingsIcon,
  unverified: MailIcon,
  quiz: QuizIcon,
  discography: SongsIcon,
  titles: TagIcon,
  achievements: AwardIcon,
  team: UserCheckIcon,
} satisfies Record<string, (props: SVGProps<SVGSVGElement>) => ReactNode>;

/** `icon` is a key, not a component: the items come from the (server) layout. */
export type DevNavItem = { href: string; label: string; icon: keyof typeof ICONS };

/**
 * Sidebar of the dev panel (#34, sidebar since #42). The layout passes only the items the
 * viewer's role may open. Same pattern as the account settings sidebar (#37): plain links with
 * `aria-current="page"` (navigation between pages, so no ARIA tabs), Tab moves through them and
 * Enter opens one. From `md` up a vertical list with a gold bar on the current section; below
 * that a row of tabs that scrolls sideways. Users also covers every user page under
 * `/dev/profiles/`, and a section stays current on its sub pages (`/dev/quiz/<id>`). With 9
 * items the mobile row is wider than the screen, so the current tab is scrolled into view (only
 * that row scrolls, never the page; does nothing on the sidebar, which doesn't overflow).
 */
export function DevNav({ items }: { items: DevNavItem[] }) {
  const pathname = usePathname();
  const current = (href: string) =>
    href === "/dev"
      ? pathname === "/dev" || pathname.startsWith("/dev/profiles/")
      : pathname === href || pathname.startsWith(`${href}/`);

  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !link || list.scrollWidth <= list.clientWidth) return;
    const offset = link.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollLeft += offset - (list.clientWidth - link.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav aria-label="Dev panel" className="min-w-0 md:sticky md:top-24">
      <ul
        ref={listRef}
        className="border-border -mx-4 flex gap-1 overflow-x-auto border-b px-4 md:mx-0 md:flex-col md:overflow-visible md:border-b-0 md:px-0"
      >
        {items.map((item) => {
          const active = current(item.href);
          const Icon = ICONS[item.icon];
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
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
                <Icon className={cn("size-4 shrink-0", active ? "text-gold-300" : "text-subtle")} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
