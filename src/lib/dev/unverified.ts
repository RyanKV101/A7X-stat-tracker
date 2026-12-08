import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export const UNVERIFIED_PAGE_SIZE = 50;

export type UnverifiedSignUp = {
  id: string;
  username: string;
  email: string | null;
  createdAt: string;
  confirmationSentAt: string | null;
  /** The username was already freed (it's the fan_<12 hex> placeholder). */
  released: boolean;
};

export type UnverifiedPage = {
  entries: UnverifiedSignUp[];
  total: number;
  page: number;
  pageCount: number;
};

/** Parses `?page=` (1-based); anything else is page 1. */
export function toPageNumber(value: unknown): number {
  const page = typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/**
 * Sign-ups that never confirmed their email (#34), oldest first, 50 per page. Owner and devs
 * only. Null on failure. Cached per request; reads cookies.
 */
export const listUnverifiedSignUps = cache(async (page: number): Promise<UnverifiedPage | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_list_unverified", {
      p_limit: UNVERIFIED_PAGE_SIZE,
      p_offset: (page - 1) * UNVERIFIED_PAGE_SIZE,
    });
    if (error) return null;
    const total = data[0]?.total_matches ?? 0;
    return {
      entries: data.map((row) => ({
        id: row.id,
        username: row.username,
        email: row.email || null,
        createdAt: row.created_at,
        confirmationSentAt: row.confirmation_sent_at || null,
        released: row.released,
      })),
      total,
      page,
      pageCount: Math.max(1, Math.ceil(total / UNVERIFIED_PAGE_SIZE)),
    };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});
