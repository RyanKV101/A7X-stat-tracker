import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database.types";

import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase auth session and writes the updated cookies to both
 * the request (for Server Components) and the response (for the browser).
 * With `devOnly` (the dev panel, #33) everyone but devs gets the 404 page with a real 404 status,
 * so the panel looks like it doesn't exist. The pages check the role again themselves.
 */
export async function updateSession(request: NextRequest, options: { devOnly?: boolean } = {}) {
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

  if (options.devOnly) {
    const { data, error } = await supabase.rpc("is_dev");
    if (error || data !== true) {
      // A private path (leading underscore) never matches a route, so Next renders not-found
      // with status 404. Keep the refreshed session cookies.
      const notFound = NextResponse.rewrite(new URL("/_not-a-page", request.url));
      response.cookies.getAll().forEach((cookie) => notFound.cookies.set(cookie));
      return notFound;
    }
  }

  return response;
}
