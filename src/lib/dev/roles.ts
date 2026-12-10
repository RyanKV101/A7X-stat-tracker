import type { Database } from "@/types/database.types";

/**
 * Staff roles of the dev panel (#34). Pure, so client components can use it too. The database
 * is what enforces them (`staff_assert`, `dev_check_target`, `dev_grant_role`); these helpers only
 * decide what the panel shows.
 *
 * - owner (Ryan): everything, and the only one who manages devs and head mods.
 * - dev: everything except managing roles.
 * - head_mod: moderation, tags, special titles; adds and removes mods.
 * - mod: moderation, tags, special titles.
 */
export type StaffRole = Database["public"]["Enums"]["staff_role"];

export const STAFF_ROLES = ["owner", "dev", "head_mod", "mod"] as const satisfies StaffRole[];

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  owner: "Owner",
  dev: "Dev",
  head_mod: "Head mod",
  mod: "Mod",
};

export const STAFF_ROLE_DESCRIPTIONS: Record<StaffRole, string> = {
  owner: "Everything, including who is on the team.",
  dev: "Everything except managing the team: accounts, bans, listening data.",
  head_mod: "Moderates profiles, tags and titles, and adds or removes mods.",
  mod: "Moderates profiles, tags and titles.",
};

export function toStaffRole(value: unknown): StaffRole | null {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value)
    ? (value as StaffRole)
    : null;
}

/** Owner and devs: account details, bans, deletes, listening data, unverified sign-ups. */
export function hasDevPowers(role: StaffRole | null): boolean {
  return role === "owner" || role === "dev";
}

/** Roles `actor` may give someone (and take away again). */
export function grantableRoles(actor: StaffRole | null): StaffRole[] {
  if (actor === "owner") return ["dev", "head_mod", "mod"];
  if (actor === "head_mod") return ["mod"];
  return [];
}

export function canManageTeam(actor: StaffRole | null): boolean {
  return grantableRoles(actor).length > 0;
}

/** Whether `actor` may remove `target`'s role (never their own, never the owner's). */
export function canRevokeRole(
  actor: StaffRole | null,
  target: StaffRole,
  isSelf: boolean,
): boolean {
  return !isSelf && target !== "owner" && grantableRoles(actor).includes(target);
}

/**
 * Whether `actor` may moderate a profile whose owner has `target` (null = not staff). Mirrors
 * `dev_check_target`: mods can't act on staff, only the owner acts on the owner, yourself is fine.
 */
export function canModerate(actor: StaffRole | null, target: StaffRole | null, isSelf: boolean) {
  if (!actor) return false;
  if (isSelf || target === null) return true;
  return target !== "owner" && hasDevPowers(actor);
}

/** The "No role" choice in the team editor (#43): taking someone off the team. */
export const NO_STAFF_ROLE = "none";
export type TeamRoleChoice = StaffRole | typeof NO_STAFF_ROLE;

export function toTeamRoleChoice(value: unknown): TeamRoleChoice | null {
  return value === NO_STAFF_ROLE ? NO_STAFF_ROLE : toStaffRole(value);
}

/**
 * Why `actor` can't change someone's role in the team editor (#43), or null when they can.
 * Mirrors `dev_grant_role` / `dev_revoke_role`; the database checks it all again.
 */
export function teamRoleBlock(
  actor: StaffRole | null,
  target: { role: StaffRole | null; isSelf: boolean; verified: boolean; suspended: boolean },
): string | null {
  if (!canManageTeam(actor)) return "Only the owner and head mods can change the team.";
  if (target.isSelf) return "You can't change your own role.";
  if (target.role === "owner") return "The owner role can only be changed in the database.";
  if (target.role && !grantableRoles(actor).includes(target.role)) {
    return `Only the owner can change the role of a ${STAFF_ROLE_LABELS[target.role].toLowerCase()}.`;
  }
  if (!target.role && !target.verified) return "Only verified accounts can join the team.";
  if (!target.role && target.suspended) {
    return "This user is suspended. Lift the suspension before giving them a role.";
  }
  return null;
}

/** Name of the panel in menus and headings. */
export function panelName(role: StaffRole | null): string {
  return hasDevPowers(role) ? "Dev panel" : "Mod panel";
}
