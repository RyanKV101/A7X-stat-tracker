import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Whether an email is already used by an account (fix after #15): verified, still waiting for
 * verification, or as someone's pending new address. Uses `email_registered()` with the secret
 * key (the function isn't callable through the public API). "unknown" when the check fails; the
 * sign-up then goes on and Supabase's own check still catches verified accounts.
 * Server only.
 */
export async function emailAvailability(email: string): Promise<"available" | "taken" | "unknown"> {
  try {
    const { data, error } = await createAdminClient().rpc("email_registered", { p_email: email });
    if (error || typeof data !== "boolean") return "unknown";
    return data ? "taken" : "available";
  } catch {
    return "unknown";
  }
}
