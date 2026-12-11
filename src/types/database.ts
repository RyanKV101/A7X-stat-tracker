import type { Database as Generated } from "./database.types";

export type { Json } from "./database.types";

/**
 * `supabase gen types` marks every function argument as non-null, but some of
 * our functions take `null` on purpose (clear a value, "until lifted"). Those
 * arguments are widened here so `npm run db:types` can overwrite
 * `database.types.ts` without breaking the build. Use this `Database` for the
 * Supabase clients.
 */
type Functions = Generated["public"]["Functions"];

type WithNullable<Name extends keyof Functions, Keys extends keyof Functions[Name]["Args"]> = Omit<
  Functions[Name],
  "Args"
> & {
  Args: Omit<Functions[Name]["Args"], Keys> & {
    [K in Keys]: Functions[Name]["Args"][K] | null;
  };
};

type NullableArgs = {
  dev_update_album: WithNullable<"dev_update_album", "p_cover_url" | "p_release_date">;
  dev_update_profile: WithNullable<"dev_update_profile", "p_nickname" | "p_bio">;
  dev_set_listener_title: WithNullable<"dev_set_listener_title", "p_label">;
  dev_set_special_title: WithNullable<"dev_set_special_title", "p_label">;
  dev_suspend_user: WithNullable<"dev_suspend_user", "p_until">;
  dev_update_song: WithNullable<"dev_update_song", "p_backstory">;
};

export type Database = Omit<Generated, "public"> & {
  public: Omit<Generated["public"], "Functions"> & {
    Functions: Omit<Functions, keyof NullableArgs> & NullableArgs;
  };
};
