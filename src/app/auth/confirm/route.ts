import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/** Email link types this app sends (sign-up, password reset; email change follows in #18). */
const OTP_TYPES = new Set<EmailOtpType>(["signup", "email", "recovery", "email_change"]);

/**
 * Landing page for the links in auth emails (#15).
 *
 * - Our templates link here with `?token_hash=...&type=...` -> `verifyOtp` (works in any browser).
 * - Supabase's default templates send `?code=...` (PKCE) -> `exchangeCodeForSession` (only works in
 *   the browser that asked for the email; kept as a fallback).
 * - Expired or used links arrive with `?error_code=...` -> back to the right form with a message.
 *
 * Where you end up depends on the link type, never on a URL parameter (no open redirects).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");
  const isRecovery = type === "recovery";
  const failed = isRecovery ? "/forgot-password?error=link_expired" : "/login?error=link_expired";

  if (params.has("error") || params.has("error_code")) redirect(failed);

  const supabase = await createClient();

  if (tokenHash && type && OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) redirect(failed);
    if (isRecovery) redirect("/reset-password");
    if (type === "email_change") redirect("/profile");
    redirect("/profile/setup?welcome=1");
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) redirect(failed);
    redirect("/profile/setup?welcome=1");
  }

  redirect("/login?error=link_invalid");
}
