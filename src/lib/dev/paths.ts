/** Paths of the dev panel (#33): the proxy answers 404 there for everyone but staff (#34). */
export function isDevPath(pathname: string): boolean {
  return pathname === "/dev" || pathname.startsWith("/dev/");
}

/** Panel paths only the owner and devs may open (#34): mods get the 404 there too. */
export function isDevOnlyPath(pathname: string): boolean {
  return pathname === "/dev/unverified" || pathname.startsWith("/dev/unverified/");
}

/** Who the proxy lets through on a path: `staff` (any role), `dev` (owner + dev) or everyone. */
export function panelAccess(pathname: string): "staff" | "dev" | null {
  if (isDevOnlyPath(pathname)) return "dev";
  return isDevPath(pathname) ? "staff" : null;
}
