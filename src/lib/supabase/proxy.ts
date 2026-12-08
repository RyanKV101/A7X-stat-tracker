import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database.types";

import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase auth session and writes the updated cookies to both
 * the request (for Server Components) and the response (for the browser).
 * With `panel` (the dev panel, #33/#34) everyone without the needed role gets the 404 page with a
 * real 404 status, so the panel looks like it doesn't exist: `staff` = any staff role (owner,
 * dev, head mod, mod), `dev` = owner or dev. The pages check the role again themselves.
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
  await supabase.auth.getClaims();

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
