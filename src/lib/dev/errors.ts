/**
 * Messages for the errors of the dev functions (codes and names in the migrations
 * `20261208090000_dev_user_tools.sql` (#34), `20261208180000_dev_content.sql` (#35) and
 * `20261209090000_dev_dashboard.sql` (#36), `20261209150000_listener_title_ladder.sql` (#38)). Shared by the server actions.
 */

export type DevActionResult =
  | {
      status: "ok";
      message: string;
      /** Id of what was just created (#35: new quiz question or release). */
      id?: number;
    }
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
  invalid_tier: "Pick one of the tiers. If you did, it was just removed: reload the page.",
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
  // #35 content
  question_not_found: "This question doesn't exist anymore.",
  album_not_found: "This release doesn't exist anymore.",
  song_not_found: "This song doesn't exist anymore.",
  invalid_slug: "Use lowercase letters, numbers and single hyphens for the slug.",
  invalid_question: "Write a question of up to 300 characters.",
  invalid_answers: "Fill in all 4 answers, each up to 120 characters.",
  answers_not_distinct: "The 4 answers must all be different.",
  correct_not_in_answers: "Mark which answer is right.",
  invalid_explanation: "Write an explanation of up to 1,000 characters.",
  invalid_source: "Every source needs a name and a full link (https://…).",
  duplicate_question: "There's already a question with this text.",
  invalid_title: "Write a title (up to 100 characters for a release, 150 for a song).",
  invalid_album_type: "Pick a type.",
  invalid_year: "Use a year between 1999 and 2100.",
  invalid_release_date: "The date has to be in the release year.",
  invalid_cover_url: "Use a Spotify cover link (https://i.scdn.co/image/…), or leave it empty.",
  invalid_position: "Use a disc from 1 to 20 and a track from 1 to 999.",
  invalid_duration: "Use a length between 1 second and 2 hours.",
  invalid_backstory: "Keep the backstory under 2,000 characters, without special characters.",
  invalid_spotify_uri: "Spotify sent a link we can't use. Try the album again.",
  no_songs: "Pick at least one song (and at most 100).",
  duplicate_position: "Two songs have the same disc and track number.",
  // #38 listener title ladder
  invalid_tier_count: "There must be 3 to 15 tiers.",
  invalid_emblem: "Pick an emblem colour for every tier.",
  tier_list_changed:
    "Someone else changed the listener titles in the meantime. Reload the page and try again.",
  invalid_tier_name: "Every tier needs a name of up to 32 characters.",
  duplicate_tier_name: "Every tier needs its own name.",
  invalid_minutes: "Use whole minutes from 1 to 1,000,000.",
  minutes_not_rising: "Minutes must rise from tier to tier in every range.",
  // #48 achievements
  achievement_not_found: "This achievement doesn't exist anymore. Reload the page.",
  // #36 site switches
  announcement_text_required: "Write the text of the banner.",
  invalid_announcement_text: "Keep the banner to 200 characters, without special characters.",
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
  // Named errors: P0001/P0002, and since #35 also check violations (23514) raised with a name.
  const named =
    error.code === "P0001" ||
    error.code === "P0002" ||
    (error.code === "23514" && !!error.message && error.message in MESSAGES);
  const key = named ? (error.message ?? "") : (error.code ?? "");
  const message = overrides[key] ?? MESSAGES[key];
  if (!message) return SOMETHING_WRONG;
  return fields[key]
    ? { status: "error", message, field: fields[key] }
    : { status: "error", message };
}
