import { randomBytes } from "node:crypto";

import { type NextRequest, NextResponse } from "next/server";

import { lastfmAuthUrl, lastfmConfigured } from "@/lib/lastfm/api";
import {
  connectCookieValue,
  LASTFM_CONNECT_COOKIE,
  LASTFM_CONNECT_COOKIE_PATH,
  LASTFM_CONNECT_MAX_AGE,
} from "@/lib/lastfm/connect-cookie";
import { createClient } from "@/lib/supabase/server";

/**
 * "Connect Last.fm" (#22): sends the logged-in user to Last.fm to allow access. Last.fm comes back
 * to /stats/lastfm/callback with a token. Logged out -> log in first.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.redirect(new URL("/login?next=/stats", origin));

  if (!lastfmConfigured()) {
    return NextResponse.redirect(new URL("/stats?lastfm=unavailable#lastfm", origin));
  }

  const response = NextResponse.redirect(lastfmAuthUrl(`${origin}/stats/lastfm/callback`));
  response.cookies.set(
    LASTFM_CONNECT_COOKIE,
    connectCookieValue(userId, randomBytes(16).toString("hex")),
    {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: LASTFM_CONNECT_COOKIE_PATH,
      maxAge: LASTFM_CONNECT_MAX_AGE,
    },
  );
  return response;
}
