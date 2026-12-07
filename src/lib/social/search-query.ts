/**
 * Fan search query rules (#31), shared by the search box (browser) and the loader (server). Pure:
 * no server imports. The database function `search_profiles` applies the same rules again.
 */

/** Fewer characters than this give no results (a single letter would match almost everyone). */
export const FAN_QUERY_MIN = 2;
/** Longer than a username or nickname can be (20 / 40), with some room. */
export const FAN_QUERY_MAX = 50;
/** Results shown per search; when there are more, the page asks to keep typing. */
export const FAN_SEARCH_LIMIT = 20;

/** Trims, drops a leading "@" and collapses whitespace: "  @Dev  Bat " -> "Dev Bat". */
export function normalizeFanQuery(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^@+/, "").replace(/\s+/g, " ").trim().slice(0, FAN_QUERY_MAX);
}

/** The `/fans` URL for a query (no `?q=` when empty). */
export function fanSearchHref(query: string): string {
  const q = normalizeFanQuery(query);
  return q ? `/fans?q=${encodeURIComponent(q)}` : "/fans";
}
