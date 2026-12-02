import { siteUrl } from "@/lib/site-url";

import { LISTENS_PAGE_SIZE, type ListensPage, parseListensPage } from "./listens";

/**
 * ListenBrainz API client (#22). Server only: it sends the user's token.
 * Docs: https://listenbrainz.readthedocs.io/en/latest/users/api/
 * - Every call has a User-Agent with a way to contact us (required by ListenBrainz): the site URL.
 * - Max ~1 call per second per app: calls in one server process are spaced out, and 429 answers
 *   become a `rate-limited` error (the sync tries again later).
 */

const API_URL = "https://api.listenbrainz.org/1";
const TIMEOUT_MS = 15_000;
/** Downloading an export ZIP can take a while for big histories. */
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MIN_INTERVAL_MS = 1_000;

export const USER_AGENT = `A7X-Stat-Tracker/1.0 ( ${siteUrl} )`;

/**
 * - `token` = ListenBrainz doesn't accept the token (reset or account gone): connect again.
 * - `rate-limited` = slow down, try later.
 * - `unavailable` = down, timed out or an answer we can't read: try later.
 */
export type ListenBrainzErrorKind = "token" | "rate-limited" | "unavailable";

export class ListenBrainzError extends Error {
  constructor(
    readonly kind: ListenBrainzErrorKind,
    readonly status: number | null,
    message: string,
  ) {
    super(message);
    this.name = "ListenBrainzError";
  }
}

let nextCallAt = 0;

/** Waits so calls from this process stay ~1 second apart. */
async function pace() {
  const now = Date.now();
  const wait = nextCallAt - now;
  nextCallAt = Math.max(now, nextCallAt) + MIN_INTERVAL_MS;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

type CallOptions = { token: string; method?: "GET" | "POST"; body?: unknown; timeout?: number };

async function request(path: string, options: CallOptions): Promise<Response> {
  await pace();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Token ${options.token}`,
        "User-Agent": USER_AGENT,
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeout ?? TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new ListenBrainzError("unavailable", null, `ListenBrainz ${path}: no response`);
  }
  if (response.ok) return response;
  if (response.status === 401 || response.status === 403) {
    throw new ListenBrainzError("token", response.status, `ListenBrainz ${path}: unauthorized`);
  }
  if (response.status === 429) {
    const resetIn = Number(response.headers.get("X-RateLimit-Reset-In"));
    if (Number.isFinite(resetIn) && resetIn > 0) nextCallAt = Date.now() + resetIn * 1000;
    throw new ListenBrainzError("rate-limited", 429, `ListenBrainz ${path}: rate limited`);
  }
  throw new ListenBrainzError(
    "unavailable",
    response.status,
    `ListenBrainz ${path}: HTTP ${response.status}`,
  );
}

/**
 * JSON answer of a call. ListenBrainz's bot protection now and then answers with an HTML
 * "Verifying your browser" page (status 200) instead; that call is tried once more after a short
 * wait, then it counts as `unavailable` (try again later).
 */
async function json(path: string, options: CallOptions): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const response = await request(path, options);
    if (!(response.headers.get("content-type") ?? "").includes("json") && attempt === 1) {
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      continue;
    }
    try {
      return await response.json();
    } catch {
      throw new ListenBrainzError("unavailable", response.status, `ListenBrainz ${path}: bad JSON`);
    }
  }
}

/** The account a token belongs to, or null when ListenBrainz says the token isn't valid. */
export async function validateToken(token: string): Promise<{ username: string } | null> {
  const data = (await json("/validate-token", { token })) as {
    valid?: unknown;
    user_name?: unknown;
  };
  if (data?.valid !== true) return null;
  if (typeof data.user_name !== "string" || !data.user_name) {
    throw new ListenBrainzError("unavailable", null, "ListenBrainz validate-token: no user name");
  }
  return { username: data.user_name };
}

function userPath(username: string, rest: string) {
  return `/user/${encodeURIComponent(username)}/${rest}`;
}

/** 404 on a user path = the account was renamed or deleted: treat like a bad token. */
async function userJson(username: string, rest: string, token: string) {
  try {
    return await json(userPath(username, rest), { token });
  } catch (error) {
    if (error instanceof ListenBrainzError && error.status === 404) {
      throw new ListenBrainzError("token", 404, `ListenBrainz user ${username} not found`);
    }
    throw error;
  }
}

export async function getListenCount(username: string, token: string): Promise<number> {
  const data = (await userJson(username, "listen-count", token)) as {
    payload?: { count?: unknown };
  };
  const count = data?.payload?.count;
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
    throw new ListenBrainzError("unavailable", null, "ListenBrainz listen-count: bad answer");
  }
  return count;
}

/** Up to 1,000 listens before `maxTs` (Unix seconds, not included), newest first. */
export async function getListensBefore(
  username: string,
  token: string,
  maxTs: number,
): Promise<ListensPage> {
  const query = new URLSearchParams({ max_ts: String(maxTs), count: String(LISTENS_PAGE_SIZE) });
  const page = parseListensPage(await userJson(username, `listens?${query}`, token));
  if (!page) throw new ListenBrainzError("unavailable", null, "ListenBrainz listens: bad answer");
  return page;
}

// ---------------------------------------------------------------------------------------------
// Export API (full history of big accounts)
// ---------------------------------------------------------------------------------------------

export type ExportStatus = "waiting" | "in_progress" | "completed" | "failed";

export type ListenBrainzExport = {
  id: number;
  status: ExportStatus;
  progress: string | null;
  /** ISO time the export was requested (its data is at least this recent). */
  created: string | null;
  availableUntil: string | null;
  /** Limited to a time range (we only use full exports). */
  ranged: boolean;
};

const STATUSES = new Set<string>(["waiting", "in_progress", "completed", "failed"]);

function parseExport(value: unknown): ListenBrainzExport | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const id = Number(item.export_id);
  const status = String(item.status);
  if (!Number.isSafeInteger(id) || !STATUSES.has(status)) return null;
  const iso = (v: unknown) =>
    typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
  return {
    id,
    status: status as ExportStatus,
    progress: typeof item.progress === "string" ? item.progress.slice(0, 200) : null,
    created: iso(item.created),
    availableUntil: iso(item.available_until),
    ranged: item.start_time != null || item.end_time != null,
  };
}

/** The user's exports, newest first. */
export async function listExports(token: string): Promise<ListenBrainzExport[]> {
  const data = await json("/export/list", { token });
  return Array.isArray(data)
    ? data.map(parseExport).filter((item): item is ListenBrainzExport => item !== null)
    : [];
}

/** Asks for a full export of the user's history. */
export async function createExport(token: string): Promise<ListenBrainzExport> {
  const data = await json("/export/", { token, method: "POST" });
  // The answer is the new export; treat a missing status as "waiting".
  const item = parseExport(
    data && typeof data === "object" ? { status: "waiting", ...(data as object) } : data,
  );
  if (!item) throw new ListenBrainzError("unavailable", null, "ListenBrainz export: bad answer");
  return item;
}

/** One export, or null when it's gone (deleted, expired, another account's). */
export async function getExport(token: string, id: number): Promise<ListenBrainzExport | null> {
  try {
    return parseExport(await json(`/export/${id}`, { token }));
  } catch (error) {
    if (error instanceof ListenBrainzError && error.status === 404) return null;
    throw error;
  }
}

/** The finished export's ZIP. */
export async function downloadExport(token: string, id: number): Promise<Blob> {
  const response = await request(`/export/${id}/download`, {
    token,
    timeout: DOWNLOAD_TIMEOUT_MS,
  });
  try {
    return await response.blob();
  } catch {
    throw new ListenBrainzError("unavailable", null, "ListenBrainz export download failed");
  }
}

/** Removes an export we're done with (best effort). */
export async function deleteExport(token: string, id: number): Promise<void> {
  try {
    await request(`/export/${id}/delete`, { token, method: "POST" });
  } catch {
    // It expires by itself after 30 days.
  }
}
