import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database.types";

import { supabaseUrl } from "./env";

/**
 * Supabase client with the secret (service role) key (#18). Bypasses RLS and can use the Auth
 * admin API, so only call it from server code after checking who the user is, and never import
 * it into a Client Component. Today only account deletion uses it.
 * Reads `SUPABASE_SECRET_KEY` when called (not at import), so `next build` works without it.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient() can only run on the server.");
  }
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Missing environment variable SUPABASE_SECRET_KEY (see .env.example).");
  }
  return createSupabaseClient<Database>(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
