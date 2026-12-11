"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";

import { EditIcon, EyeIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui";
import { cn } from "@/lib/cn";
import { PROFILE_SETTINGS_HREF, PROFILE_SETTINGS_TABS } from "@/lib/settings";

/**
 * The two buttons above the banner in profile settings (#37): the editor and the public profile
 * preview. Links with `aria-current="page"` on the one you're on.
 */
export function ProfileSettingsNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Profile settings">
      <ul className="flex flex-wrap gap-3">
        {PROFILE_SETTINGS_TABS.map((tab) => {
          const active = pathname === tab.href;
          const Icon = tab.href === PROFILE_SETTINGS_HREF ? EditIcon : EyeIcon;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={buttonClasses({
                  variant: active ? "outline" : "ghost",
                  size: "sm",
                  className: cn(active && "bg-gold-900"),
                })}
              >
                <Icon className="size-4 shrink-0" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
