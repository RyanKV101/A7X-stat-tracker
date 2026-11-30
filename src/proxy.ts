import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // Email links fall back to the Site URL when their redirect URL isn't on Supabase's allow
  // list (#15). Forward those to the page that verifies them.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/" && (searchParams.has("token_hash") || searchParams.has("code"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirm";
    return NextResponse.redirect(url);
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static files and images; run on everything else.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
