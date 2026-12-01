import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

export type PasswordCheck = "ok" | "wrong" | "rate-limited" | "error";

/**
 * Checks someone's current password before a sensitive account change (#18: email, password,
 * deleting the account). Signs in on a separate client without cookies, so the browser's own
 * session is left alone, then ends that extra session again right away.
 */
export async function verifyPassword(email: string, password: string): Promise<PasswordCheck> {
  if (!email || !password) return "wrong";

  const client = createSupabaseClient(supabaseUrl, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === "invalid_credentials") return "wrong";
      if (error.status === 429 || error.code?.startsWith("over_")) return "rate-limited";
      return "error";
    }
    // Only this extra session: the user's other sessions stay logged in.
    if (data.session) await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    return "ok";
  } catch {
    return "error";
  }
}

export const WRONG_PASSWORD = "That's not your current password.";
export const TOO_MANY_ATTEMPTS = "Too many attempts. Please wait a minute and try again.";
