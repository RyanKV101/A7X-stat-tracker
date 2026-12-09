import type { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database.types";

type Admin = ReturnType<typeof createAdminClient>;

export type CronRunStatus = "running" | "ok" | "partial" | "error";

/**
 * Records the start of a scheduled job run in `cron_runs` (#36) and returns its id, or null when
 * that fails: logging a run must never stop the job itself.
 */
export async function startCronRun(admin: Admin, job: string): Promise<number | null> {
  try {
    const { data, error } = await admin.from("cron_runs").insert({ job }).select("id").single();
    return error ? null : data.id;
  } catch {
    return null;
  }
}

/** Records how a run ended (#36). Best effort, like `startCronRun`. */
export async function finishCronRun(
  admin: Admin,
  id: number | null,
  outcome: { status: Exclude<CronRunStatus, "running">; summary?: Json; error?: string },
): Promise<void> {
  if (id === null) return;
  try {
    await admin
      .from("cron_runs")
      .update({
        status: outcome.status,
        finished_at: new Date().toISOString(),
        summary: outcome.summary ?? null,
        error: outcome.error ? outcome.error.slice(0, 500) : null,
      })
      .eq("id", id);
  } catch {
    // The run itself is done; a missing end only shows as "didn't finish" on the dashboard.
  }
}
