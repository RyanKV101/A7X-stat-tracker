/** Paths of the dev panel (#33): the proxy answers 404 there for everyone but devs. */
export function isDevPath(pathname: string): boolean {
  return pathname === "/dev" || pathname.startsWith("/dev/");
}
