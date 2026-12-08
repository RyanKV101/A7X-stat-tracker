import { formatStatsDateTime } from "@/lib/stats/export-request";

/** "2 December 2026 at 14:05" (Europe/Amsterdam) for the dev panel (#34); `empty` for null. */
export function formatDevDate(iso: string | null | undefined, empty = "Never"): string {
  if (!iso) return empty;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? empty : formatStatsDateTime(date);
}
