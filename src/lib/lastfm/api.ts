import { createHash } from "node:crypto";

import { LASTFM_PAGE_SIZE, parseRecentTracks, type RecentTracksPage } from "./recent-tracks";

/**
 * Last.fm API client (#22). Server only: it needs `LASTFM_API_SECRET` to sign calls.
 * Docs: https://www.last.fm/api (web auth: https://www.last.fm/api/webauth).
 */

const API_URL = "https://ws.audioscrobbler.com/2.0/";
const AUTH_URL = "https://www.last.fm/api/auth/";
const TIMEOUT_MS = 10_000;

function credentials() {
  if (typeof window !== "undefined") throw new Error("The Last.fm client only runs on the server.");
  const apiKey = process.env.LASTFM_API_KEY;
  const secret = process.env.LASTFM_API_SECRET;
  if (!apiKey || !secret) {
    throw new Error("Missing LASTFM_API_KEY or LASTFM_API_SECRET (see .env.example).");
  }
  return { apiKey, secret };
}

/** True when both Last.fm keys are set (the connect button checks this before redirecting). */
export function lastfmConfigured(): boolean {
  return Boolean(process.env.LASTFM_API_KEY && process.env.LASTFM_API_SECRET);
}

/**
 * `api_sig`: md5 of every parameter (except `format` and `callback`) as `<name><value>`, sorted by
 * name, followed by the secret.
 */
export function signParams(params: Record<string, string>, secret: string): string {
  const base = Object.keys(params)
    .filter((key) => key !== "format" && key !== "callback")
    .sort()
    .map((key) => `${key}${params[key]}`)
    .join("");
  return createHash("md5")
    .update(base + secret, "utf8")
    .digest("hex");
}

/**
 * Why a call failed:
 * - `session` = the session key no longer works (the user revoked access on Last.fm, or the
 *   account is gone/renamed): they have to connect again.
 * - `rate-limited` = Last.fm asked us to slow down.
 * - `unavailable` = Last.fm is down, timed out or sent something we can't read: try again later.
 */
export type LastfmErrorKind = "session" | "rate-limited" | "unavailable";

export class LastfmError extends Error {
  constructor(
    readonly kind: LastfmErrorKind,
    readonly code: number | null,
    message: string,
  ) {
    super(message);
    this.name = "LastfmError";
  }
}

// https://www.last.fm/api/errorcodes
const SESSION_ERRORS = new Set([4, 6, 9, 14, 15, 17, 26]);
const RATE_LIMIT_ERRORS = new Set([29]);

function errorKind(code: number): LastfmErrorKind {
  if (SESSION_ERRORS.has(code)) return "session";
  if (RATE_LIMIT_ERRORS.has(code)) return "rate-limited";
  return "unavailable";
}

async function call(method: string, params: Record<string, string>, signed: boolean) {
  const { apiKey, secret } = credentials();
  const all: Record<string, string> = { ...params, method, api_key: apiKey };
  if (signed) all.api_sig = signParams(all, secret);
  all.format = "json";

  let response: Response;
  try {
    response = await fetch(`${API_URL}?${new URLSearchParams(all)}`, {
      headers: { "User-Agent": "A7X-Stat-Tracker/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new LastfmError("unavailable", null, `Last.fm ${method}: no response`);
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    // handled below
  }
  if (json && typeof json === "object" && "error" in json) {
    const code = Number((json as { error: unknown }).error);
    const message = String((json as { message?: unknown }).message ?? "");
    throw new LastfmError(errorKind(code), code, `Last.fm ${method}: ${code} ${message}`);
  }
  if (!response.ok || json === null) {
    const kind = response.status === 429 ? "rate-limited" : "unavailable";
    throw new LastfmError(kind, null, `Last.fm ${method}: HTTP ${response.status}`);
  }
  return json;
}

/** Where to send the user to allow access. Last.fm comes back to `callbackUrl?token=...`. */
export function lastfmAuthUrl(callbackUrl: string): string {
  const { apiKey } = credentials();
  return `${AUTH_URL}?${new URLSearchParams({ api_key: apiKey, cb: callbackUrl })}`;
}

/** Trades the callback's token (valid 60 minutes, single use) for a session key that never expires. */
export async function getLastfmSession(token: string): Promise<{ username: string; key: string }> {
  const json = await call("auth.getSession", { token }, true);
  const session = (json as { session?: { name?: unknown; key?: unknown } }).session;
  if (typeof session?.name !== "string" || typeof session.key !== "string" || !session.key) {
    throw new LastfmError("unavailable", null, "Last.fm auth.getSession: unexpected response");
  }
  return { username: session.name, key: session.key };
}

/**
 * One page of the user's scrobbles, newest first. `from`/`to` are epoch ms (sent as seconds).
 * Signed with the session key, so it also works when the user hides their recent listening.
 */
export async function getRecentTracksPage(input: {
  username: string;
  sessionKey: string;
  page: number;
  from?: number | null;
  to?: number | null;
}): Promise<RecentTracksPage> {
  const params: Record<string, string> = {
    user: input.username,
    sk: input.sessionKey,
    page: String(input.page),
    limit: String(LASTFM_PAGE_SIZE),
  };
  if (input.from != null) params.from = String(Math.floor(input.from / 1000));
  if (input.to != null) params.to = String(Math.floor(input.to / 1000));
  const json = await call("user.getRecentTracks", params, true);
  const page = parseRecentTracks(json);
  if (!page)
    throw new LastfmError("unavailable", null, "Last.fm user.getRecentTracks: unexpected response");
  return page;
}
