"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { logOut } from "@/app/auth/actions";
import {
  ChevronDownIcon,
  EditIcon,
  LogOutIcon,
  ProfileIcon,
  SettingsIcon,
  WrenchIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui";
import type { CurrentUser } from "@/lib/auth/current-user";
import { cn } from "@/lib/cn";
import { panelName } from "@/lib/dev/roles";
import {
  ACCOUNT_SETTINGS_HREF,
  isAccountSettingsPath,
  isProfileSettingsPath,
  PROFILE_SETTINGS_HREF,
} from "@/lib/settings";

const itemClasses =
  "text-muted hover:bg-surface-raised hover:text-foreground focus-visible:bg-surface-raised focus-visible:text-foreground flex w-full cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-left text-sm transition-colors disabled:cursor-wait disabled:opacity-70 [&>svg]:size-4";

/**
 * Account menu in the desktop header (#17): the avatar opens a small panel with Profile,
 * Edit profile, Account settings (#18), Dev panel (devs only, #33) and Log out. Disclosure pattern (button +
 * `aria-expanded`), so links stay links and Tab works as usual. Closes on Escape (focus back
 * to the button), a click outside, focus leaving the menu and navigation. Below `md` the mobile menu has these instead.
 */
export function UserMenu({ user }: { user: CurrentUser }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        // Tabbing out of the menu closes it.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="hover:bg-surface-raised flex cursor-pointer items-center gap-1.5 rounded-full p-1 pr-2 transition-colors"
      >
        <Avatar name={user.name} src={user.avatarUrl} size="sm" ring />
        <ChevronDownIcon
          className={cn("text-muted size-4 transition-transform", open && "rotate-180")}
        />
        <span className="sr-only">Account menu ({user.name})</span>
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="border-border bg-surface shadow-raised absolute top-full right-0 z-50 mt-2 w-64 rounded-md border p-2"
      >
        <div className="border-border mb-2 flex flex-col border-b px-3 pt-1 pb-3">
          <span className="text-foreground truncate font-semibold">{user.name}</span>
          {user.username && <span className="text-subtle truncate text-sm">@{user.username}</span>}
        </div>
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link
              href="/profile"
              onClick={close}
              className={itemClasses}
              aria-current={pathname === "/profile" ? "page" : undefined}
            >
              <ProfileIcon />
              Your profile
            </Link>
          </li>
          <li>
            <Link
              href={PROFILE_SETTINGS_HREF}
              onClick={close}
              className={itemClasses}
              aria-current={isProfileSettingsPath(pathname) ? "page" : undefined}
            >
              <EditIcon />
              Profile settings
            </Link>
          </li>
          <li>
            <Link
              href={ACCOUNT_SETTINGS_HREF}
              onClick={close}
              className={itemClasses}
              aria-current={isAccountSettingsPath(pathname) ? "page" : undefined}
            >
              <SettingsIcon />
              Account settings
            </Link>
          </li>
          {user.staffRole && (
            <li>
              <Link
                href="/dev"
                onClick={close}
                className={itemClasses}
                aria-current={pathname === "/dev" ? "page" : undefined}
              >
                <WrenchIcon />
                {panelName(user.staffRole)}
              </Link>
            </li>
          )}
          <li className="border-border mt-1 border-t pt-1">
            <form action={logOut}>
              <LogOutItem />
            </form>
          </li>
        </ul>
      </div>
    </div>
  );
}

function LogOutItem() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={itemClasses}>
      <LogOutIcon />
      {pending ? "Logging out…" : "Log out"}
    </button>
  );
}
