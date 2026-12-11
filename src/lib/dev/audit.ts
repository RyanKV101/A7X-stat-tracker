/**
 * Pure helpers of the audit log viewer (#36): reading the filters from the URL, building links,
 * and turning an entry's `details` into readable lines. Action names come from the dev_*
 * functions of #33-#36.
 */

export type AuditQuery = {
  actor: string | null;
  action: string | null;
  user: string | null;
  before: number | null;
};

/** Readable names of the actions; unknown ones show their raw name. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  "profile_tag.add": "Added a tag",
  "profile_tag.update": "Changed a tag",
  "profile_tag.remove": "Removed a tag",
  "profile_tag.reorder": "Reordered tags",
  "profile.update": "Edited a profile",
  "profile.remove_image": "Removed a profile picture",
  "profile.release_username": "Freed a username",
  "listener_title.set": "Gave a special title",
  "listener_title.clear": "Removed a special title",
  "account.suspend": "Suspended an account",
  "account.unsuspend": "Lifted a suspension",
  "account.sign_out_everywhere": "Logged a user out everywhere",
  "account.delete": "Deleted an account",
  "account.delete_failed": "Account delete failed",
  "account.resend_verification": "Resent the verification email",
  "listenbrainz.sync": "Synced ListenBrainz",
  "listenbrainz.reset_run": "Reset a ListenBrainz sync",
  "listenbrainz.clear_error": "Cleared a ListenBrainz error",
  "plays.delete": "Deleted plays",
  "plays.redo": "Deleted plays to import again",
  "staff_role.grant": "Gave a team role",
  "staff_role.revoke": "Took away a team role",
  "quiz_question.create": "Added a quiz question",
  "quiz_question.update": "Edited a quiz question",
  "quiz_question.activate": "Put a quiz question back",
  "quiz_question.deactivate": "Took a quiz question out",
  "album.create": "Added a release",
  "album.update": "Edited a release",
  "song.update": "Edited a song",
  "listener_titles.update": "Changed the listener titles",
  "feature.enable": "Turned a feature on",
  "feature.disable": "Turned a feature off",
  "announcement.update": "Changed the announcement",
  "achievement.enable": "Turned an achievement on",
  "achievement.disable": "Turned an achievement off",
  "achievement.delete": "Deleted an achievement",
};

/** Names of the action groups (the part before the dot). */
const GROUP_LABELS: Record<string, string> = {
  profile_tag: "Tags",
  profile: "Profiles",
  listener_title: "Special titles",
  account: "Accounts",
  listenbrainz: "ListenBrainz",
  plays: "Plays",
  staff_role: "Team roles",
  quiz_question: "Quiz",
  album: "Releases",
  song: "Songs",
  listener_titles: "Listener titles",
  feature: "Feature switches",
  announcement: "Announcement",
  achievement: "Achievements",
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

/** Options for the action filter: each group ("account.") followed by its actions. */
export function auditActionOptions(actions: string[]): { value: string; label: string }[] {
  const groups = new Map<string, string[]>();
  for (const action of actions) {
    const group = action.split(".")[0] ?? action;
    groups.set(group, [...(groups.get(group) ?? []), action]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (GROUP_LABELS[a] ?? a).localeCompare(GROUP_LABELS[b] ?? b))
    .flatMap(([group, members]) => [
      ...(members.length > 1
        ? [{ value: `${group}.`, label: `${GROUP_LABELS[group] ?? group}: all` }]
        : []),
      ...members.map((action) => ({
        value: action,
        label: `${GROUP_LABELS[group] ?? group}: ${auditActionLabel(action)}`,
      })),
    ]);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTION_PATTERN = /^[a-z_]{1,40}(\.[a-z_]{0,40})?$/;
const USER_PATTERN = /^@?[A-Za-z0-9_]{1,20}$/;

function first(value: string | string[] | undefined): string | null {
  const text = Array.isArray(value) ? value[0] : value;
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
}

/** The filters in the URL (`?actor=&action=&user=&before=`); anything malformed is ignored. */
export function parseAuditQuery(params: Record<string, string | string[] | undefined>): AuditQuery {
  const actor = first(params.actor);
  const action = first(params.action);
  const user = first(params.user);
  const before = Number(first(params.before));
  return {
    actor: actor && UUID_PATTERN.test(actor) ? actor : null,
    action: action && ACTION_PATTERN.test(action) ? action : null,
    user: user && USER_PATTERN.test(user) ? user.replace(/^@/, "") : null,
    before: Number.isSafeInteger(before) && before > 0 ? before : null,
  };
}

/** `/dev/audit` with these filters (empty ones left out). */
export function auditHref(query: Partial<AuditQuery>): string {
  const params = new URLSearchParams();
  if (query.actor) params.set("actor", query.actor);
  if (query.action) params.set("action", query.action);
  if (query.user) params.set("user", query.user);
  if (query.before) params.set("before", String(query.before));
  const search = params.toString();
  return search ? `/dev/audit?${search}` : "/dev/audit";
}

export type DetailLine = { key: string; value: string; before?: string };

function show(value: unknown): string {
  if (value === null || value === undefined) return "(empty)";
  if (typeof value === "string") return value === "" ? "(empty)" : value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  // Lists of plain values (#38 removed tiers, #35 levels) read better without JSON brackets.
  if (Array.isArray(value) && value.every((v) => typeof v === "string" || typeof v === "number")) {
    return value.length ? value.join("; ") : "(empty)";
  }
  return JSON.stringify(value);
}

/** Splits `snake_case` / `camelCase` keys into words: `target_tier` -> "target tier". */
function words(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .toLowerCase();
}

/**
 * The details of an entry as lines. A `{ before, after }` diff (#35 `dev_diff`) becomes one line
 * per changed field with the old value; other keys are shown as they are, nested objects as JSON.
 */
export function auditDetailLines(details: Record<string, unknown>): DetailLine[] {
  const lines: DetailLine[] = [];
  const before = details.before;
  const after = details.after;
  const isDiff =
    before &&
    after &&
    typeof before === "object" &&
    typeof after === "object" &&
    !Array.isArray(before) &&
    !Array.isArray(after);
  for (const [key, value] of Object.entries(details)) {
    if (isDiff && (key === "before" || key === "after")) continue;
    lines.push({ key: words(key), value: show(value) });
  }
  if (isDiff) {
    const old = before as Record<string, unknown>;
    for (const [key, value] of Object.entries(after as Record<string, unknown>)) {
      lines.push({ key: words(key), value: show(value), before: show(old[key]) });
    }
  }
  return lines;
}
