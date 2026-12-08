import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  encodeSuspendedNotice,
  SUSPENDED_COOKIE,
  SUSPENDED_PATH,
  toSessionStatus,
  type SessionStatus,
} from "@/lib/auth/session-status";
import type { Database } from "@/types/database.types";

import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase auth session and writes the updated cookies to both
 * the request (for Server Components) and the response (for the browser).
 * With `panel` (the dev panel, #33/#34) everyone without the needed role gets the 404 page with a
 * real 404 status, so the panel looks like it doesn't exist: `staff` = any staff role (owner,
 * dev, head mod, mod), `dev` = owner or dev. The pages check the role again themselves.
 *
 * Every request from a logged-in user also asks the database whether the session still counts
 * (`session_status()`, fix after #34): the token is checked locally, so without this a session
 * ended with "Log out everywhere" or a suspended user stayed logged in until the token expired
 * (up to an hour). Ended -> logged out on the spot; suspended -> logged out and sent to
 * `/suspended` with the end date and reason in a short-lived cookie. When the check itself fails
 * (database unreachable, function not pushed yet) nothing happens.
 *
 * The header (account menu) lives in the root layout, which Next keeps on in-app navigation. So a
 * logout must happen on a full page load, or the old avatar stays: in-app requests with a dead
 * session get a non-page answer (Next then loads the page fully, which logs out), and after a
 * server action the next navigation reloads (`a7x_reload` marker).
 */
export async function updateSession(
  request: NextRequest,
  options: { panel?: "staff" | "dev" | null } = {},
) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Don't put any logic between createServerClient and getClaims():
  // this call is what triggers the token refresh.
  const { data: claimsData } = await supabase.auth.getClaims();

  const kind = requestKind(request);

  // Logged out by a server action below: every in-app navigation becomes a full page load until
  // one happens (prefetches can't be told apart from navigations here, so they get it too).
  const reloadPending = request.cookies.has(RELOAD_COOKIE);
  if (reloadPending && kind === "fetch") return forceReload(response);

  let dead: SessionStatus | null = null;
  if (claimsData?.claims) {
    const { data: rawStatus, error: statusError } = await supabase.rpc("session_status");
    const session = statusError ? null : toSessionStatus(rawStatus);
    if (session?.status === "ended" || session?.status === "suspended") dead = session;
  } else if (hasAuthCookie(request)) {
    // Auth cookies the client couldn't turn into a session (e.g. the account was deleted).
    dead = { status: "ended" };
  }

  if (dead) {
    // In-app navigation or prefetch: don't log out here, or the page would render logged out
    // under the old header. A forced reload turns a navigation into a full page load, which
    // comes back as `document` and logs out there; a prefetch just fails.
    if (kind === "fetch") return forceReload(response);

    // Clears the auth cookies on `request` (for this render) and `response` (for the browser).
    // Local scope: Supabase may refuse the logout call for a dead session; the cookies still go.
    await supabase.auth.signOut({ scope: "local" });

    if (kind === "action") {
      // The action keeps running, now logged out (the database refuses what needs a login). Its
      // response can't reload the page, so the next navigation does.
      setReloadMarker(response);
    } else if (dead.status === "suspended" && request.nextUrl.pathname !== SUSPENDED_PATH) {
      const redirect = NextResponse.redirect(new URL(SUSPENDED_PATH, request.url));
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      redirect.cookies.set(SUSPENDED_COOKIE, encodeSuspendedNotice(dead), {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: SUSPENDED_PATH,
        maxAge: 60 * 10,
      });
      return redirect;
    }
  }

  // A full page load shows the current header: the marker isn't needed anymore. (Set here, after
  // a possible logout, because logging out replaces `response`.)
  if (reloadPending && kind === "document") {
    response.cookies.set(RELOAD_COOKIE, "", { path: "/", maxAge: 0 });
  }

  if (options.panel) {
    const { data, error } = await supabase.rpc("staff_role");
    const allowed =
      !error && (options.panel === "dev" ? data === "owner" || data === "dev" : data !== null);
    if (!allowed) {
      // A private path (leading underscore) never matches a route, so Next renders not-found
      // with status 404. Keep the refreshed session cookies.
      const notFound = NextResponse.rewrite(new URL("/_not-a-page", request.url));
      response.cookies.getAll().forEach((cookie) => notFound.cookies.set(cookie));
      return notFound;
    }
  }

  return response;
}

type RequestKind = "document" | "fetch" | "action";

/**
 * A full page load, an in-app request (navigation or prefetch: Next strips its own `rsc` /
 * prefetch headers before the proxy, so those two look the same here) or a server action.
 */
function requestKind(request: NextRequest): RequestKind {
  const headers = request.headers;
  if (headers.has("next-action")) return "action";
  const dest = headers.get("sec-fetch-dest");
  if (dest === "document" || (!dest && !headers.has("next-url"))) return "document";
  return "fetch";
}

/** Supabase's auth cookies (`sb-<project>-auth-token`, possibly split into `.0`, `.1`, ...). */
function hasAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(({ name, value }) => value !== "" && /^sb-.+-auth-token(\.\d+)?$/.test(name));
}

/** Marker: in-app navigations reload the page until the next full page load. */
const RELOAD_COOKIE = "a7x_reload";

function setReloadMarker(response: NextResponse) {
  response.cookies.set(RELOAD_COOKIE, "1", { path: "/", sameSite: "lax", maxAge: 60 * 60 });
}

/**
 * Answer for an in-app request that has to become a full page load: not page data and not a 2xx,
 * which Next's router treats as "load this URL normally". Keeps the cookies `response` set.
 */
function forceReload(response: NextResponse) {
  const reload = new NextResponse(null, { status: 409, headers: { "cache-control": "no-store" } });
  response.cookies.getAll().forEach((cookie) => reload.cookies.set(cookie));
  return reload;
}
