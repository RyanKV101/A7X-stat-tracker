import type { Json } from "@/types/database.types";

/**
 * Session check (fix after #34). The login token is checked locally, so a session that was ended
 * ("Log out everywhere") or a user who was suspended would otherwise stay logged in until the
 * token expires (up to an hour). The proxy asks `session_status()` on every request from a
 * logged-in user and acts on the answer. Pure, so it can be tested and used by the proxy.
 */
export type SessionStatus =
  | { status: "anonymous" | "active" | "ended" }
  | { status: "suspended"; until: string | null; reason: string | null };

export function toSessionStatus(raw: Json | null | undefined): SessionStatus | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const status = raw.status;
  if (status === "anonymous" || status === "active" || status === "ended") return { status };
  if (status === "suspended") {
    return {
      status,
      until: typeof raw.until === "string" ? raw.until : null,
      reason: typeof raw.reason === "string" && raw.reason !== "" ? raw.reason : null,
    };
  }
  return null;
}

/** Cookie that carries the suspension to `/suspended` after the proxy logged the user out. */
export const SUSPENDED_COOKIE = "a7x_suspended";
export const SUSPENDED_PATH = "/suspended";

export type SuspendedNotice = { until: string | null; reason: string | null };

export function encodeSuspendedNotice(notice: SuspendedNotice): string {
  return JSON.stringify({ until: notice.until, reason: notice.reason });
}

/** Reads the cookie value; anything unexpected becomes null (the page then shows a plain notice). */
export function decodeSuspendedNotice(value: string | undefined): SuspendedNotice | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const { until, reason } = parsed as Record<string, unknown>;
    return {
      until: typeof until === "string" && !Number.isNaN(Date.parse(until)) ? until : null,
      reason: typeof reason === "string" && reason !== "" ? reason.slice(0, 300) : null,
    };
  } catch {
    return null;
  }
}
