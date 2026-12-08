"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonClasses } from "@/components/ui";
import { cn } from "@/lib/cn";

export type DevNavItem = { href: string; label: string };

/**
 * Sections of the dev panel (#34). Users covers the search and every user page under it. The
 * layout passes only the items the viewer's role may open.
 */
export function DevNav({ items }: { items: DevNavItem[] }) {
  const pathname = usePathname();
  const current = (href: string) =>
    href === "/dev"
      ? pathname === "/dev" || pathname.startsWith("/dev/profiles/")
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav aria-label="Dev panel">
      <ul className="border-border flex flex-wrap gap-2 border-b pb-4">
        {items.map((item) => {
          const active = current(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={buttonClasses({
                  variant: active ? "outline" : "ghost",
                  size: "sm",
                  className: cn(active && "bg-gold-900"),
                })}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
