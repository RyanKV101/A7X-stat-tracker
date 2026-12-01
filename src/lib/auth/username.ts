import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Whether a username is free (#15, moved here in #17). `profiles.username` is citext, so the
 * match is case-insensitive like the unique index. `exceptUserId` leaves that user's own row out,
 * so someone can change only the casing of their own username.
 * "unknown" when the query failed; the unique index still has the final say.
 */
export async function usernameAvailability(
  supabase: Supabase,
  username: string,
  { exceptUserId }: { exceptUserId?: string } = {},
): Promise<"available" | "taken" | "unknown"> {
  let query = supabase.from("profiles").select("id").eq("username", username);
  if (exceptUserId) query = query.neq("id", exceptUserId);
  const { data, error } = await query.limit(1);
  if (error) return "unknown";
  return data.length > 0 ? "taken" : "available";
}
