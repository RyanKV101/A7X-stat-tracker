/** A route's id segment -> a positive database id (bigint identity), or null (#35). */
export function toContentId(value: string): number | null {
  if (!/^[1-9]\d{0,14}$/.test(value)) return null;
  return Number(value);
}
