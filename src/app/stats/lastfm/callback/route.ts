import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { getLastfmSession, LastfmError } from "@/lib/lastfm/api";
import {
  connectCookieMatches,
  LASTFM_CONNECT_COOKIE,
  LASTFM_CONNECT_COOKIE_PATH,
  type LastfmNotice,
} from "@/lib/lastfm/connect-cookie";
import { saveLastfmConnection } from "@/lib/lastfm/connection";
import { createClient } from "@/lib/supabase/server";

const TOKEN = /^[A-Za-z0-9]{1,64}$/;

/**
 * Last.fm sends the user back here after "Yes, allow access" (#22) with `?token=...`. The token
 * is traded for a session key (`auth.getSession`, signed) and stored with the secret-key client.
 * Ends on /stats, where the full history import starts right away.
 * Only accepted in the browser that clicked "Connect Last.fm", for the same logged-in user
 * (connect cookie); otherwise -> `?lastfm=expired`, nothing is stored.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const back = (notice: LastfmNotice) => {
    const response = NextResponse.redirect(new URL(`/stats?lastfm=${notice}#lastfm`, origin));
    response.cookies.set(LASTFM_CONNECT_COOKIE, "", {
      path: LASTFM_CONNECT_COOKIE_PATH,
      maxAge: 0,
    });
    return response;
  };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.redirect(new URL("/login?next=/stats", origin));

  if (!connectCookieMatches(request.cookies.get(LASTFM_CONNECT_COOKIE)?.value, userId)) {
    return back("expired");
  }
  const token = request.nextUrl.searchParams.get("token");
  if (!token || !TOKEN.test(token)) return back("failed");

  try {
    const session = await getLastfmSession(token);
    await saveLastfmConnection(userId, session);
  } catch (error) {
    // 4/14/15 = token invalid, not authorized or expired: start again.
    if (error instanceof LastfmError && error.kind === "session") return back("expired");
    console.error("Connecting Last.fm failed", error);
    return back("failed");
  }

  revalidatePath("/stats");
  return back("connected");
}
