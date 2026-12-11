/** Link to a user's page in the dev panel (#33 tags, #34 everything about the user). */
export function devProfileHref(profileId: string) {
  return `/dev/profiles/${profileId}`;
}

/** Paths of the dev panel (#33): the proxy answers 404 there for everyone but staff (#34). */
export function isDevPath(pathname: string): boolean {
  return pathname === "/dev" || pathname.startsWith("/dev/");
}

/**
 * Sections only the owner and devs may open: unverified sign-ups (#34), content (#35), and the
 * dashboard, audit log and site switches (#36), achievements (#48).
 */
const DEV_ONLY_SECTIONS = [
  "/dev/dashboard",
  "/dev/audit",
  "/dev/site",
  "/dev/unverified",
  "/dev/quiz",
  "/dev/discography",
  "/dev/titles",
  "/dev/achievements",
];

/** Panel paths only the owner and devs may open: mods get the 404 there too. */
export function isDevOnlyPath(pathname: string): boolean {
  return DEV_ONLY_SECTIONS.some(
    (section) => pathname === section || pathname.startsWith(`${section}/`),
  );
}

/** Who the proxy lets through on a path: `staff` (any role), `dev` (owner + dev) or everyone. */
export function panelAccess(pathname: string): "staff" | "dev" | null {
  if (isDevOnlyPath(pathname)) return "dev";
  return isDevPath(pathname) ? "staff" : null;
}
