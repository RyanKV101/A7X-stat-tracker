"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { legacyHashTarget } from "@/lib/settings";

/**
 * Sends old links like `/account#listening-data` and `/profile/edit#privacy` to the page that
 * section moved to (#37). The hash never reaches the server, so this runs in the browser; any
 * other hash (e.g. `#account-delete-heading`) is left alone.
 */
export function LegacyHashRedirect() {
  const router = useRouter();

  useEffect(() => {
    const target = legacyHashTarget(window.location.hash);
    if (target) router.replace(target);
  }, [router]);

  return null;
}
