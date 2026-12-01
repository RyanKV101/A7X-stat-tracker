import { siteUrl } from "@/lib/site-url";

/**
 * Where the links in auth emails land (#15). The email templates append `?token_hash=...&type=...`
 * to this URL; `src/app/auth/confirm/route.ts` verifies the token and logs the user in.
 * It must match an entry in Supabase's Redirect URLs, or Supabase falls back to the Site URL
 * (the proxy forwards those links to /auth/confirm as well).
 * Moved out of the auth actions in #18 (a "use server" file can only export actions).
 */
export const AUTH_CONFIRM_URL = `${siteUrl}/auth/confirm`;
