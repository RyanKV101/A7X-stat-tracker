/**
 * Messages for the errors of the #34 dev functions (codes and names in the migration
 * `20261208090000_dev_user_tools.sql`). Shared by the server actions.
 */

export type DevActionResult =
  | { status: "ok"; message: string }
  | {
      status: "error";
      message: string;
      /** Set when one field is what's wrong, so the form can mark it. */
      field?: string;
    };

export const NO_ROLE: DevActionResult = {
  status: "error",
  message: "Your role doesn't allow this. If it did, your role was just changed or removed.",
};

export const SOMETHING_WRONG: DevActionResult = {
  status: "error",
  message: "Something went wrong on our side. Please try again in a moment.",
};

const MESSAGES: Record<string, string> = {
  user_not_found: "This user doesn't exist anymore.",
  profile_not_found: "This user doesn't exist anymore.",
  target_is_staff:
    "This user is on the team. Only devs can do this to mods, and nobody but the owner to the owner. For bans and deletes, remove their role first.",
  cannot_target_self: "You can't do this to your own account.",
  invalid_until: "Pick an end date in the future.",
  invalid_reason: "Write down a reason of up to 300 characters.",
  not_suspended: "This user isn't suspended (anymore).",
  no_image: "There's nothing to remove: it was already gone.",
  invalid_kind: "Something went wrong on our side. Please try again in a moment.",
  invalid_tier: "Pick one of the 8 tiers.",
  no_override: "There's no special title to remove (anymore).",
  user_verified: "This user verified their email in the meantime, so their username stays.",
  already_released: "This username was already freed.",
  not_connected: "This user has no ListenBrainz connection (anymore).",
  nothing_to_do: "There's nothing to reset: no sync is running and there's no error.",
  redo_not_supported: "Only ListenBrainz plays can be imported again from here.",
  role_not_allowed: "Your role can't give or take away that role.",
  already_has_role: "They already have that role.",
  user_not_verified: "Only verified accounts can join the team.",
  user_suspended: "This user is suspended. Lift the suspension first.",
  not_staff: "They're not on the team (anymore).",
  invalid_role: "Pick one of the roles.",
};

/**
 * Maps a database error to a result. `fields` points an error name or code (e.g. "23505") at a
 * form field, `overrides` replaces a message.
 */
export function devErrorResult(
  error: { code?: string; message?: string },
  {
    fields = {},
    overrides = {},
  }: { fields?: Record<string, string>; overrides?: Record<string, string> } = {},
): DevActionResult {
  if (error.code === "42501") return NO_ROLE;
  const key =
    error.code === "P0001" || error.code === "P0002" ? (error.message ?? "") : (error.code ?? "");
  const message = overrides[key] ?? MESSAGES[key];
  if (!message) return SOMETHING_WRONG;
  return fields[key]
    ? { status: "error", message, field: fields[key] }
    : { status: "error", message };
}
