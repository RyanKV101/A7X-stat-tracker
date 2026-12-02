import { CalendarIcon, ClockIcon } from "@/components/icons";
import { Badge, buttonClasses, Card } from "@/components/ui";
import {
  daysAgo,
  exportReminderHref,
  type ExportWait,
  formatCalendarDay,
  formatStatsDate,
  SPOTIFY_EXPORT_MAX_DAYS,
} from "@/lib/stats/export-request";

import { CancelExportForm, RequestExportForm } from "./export-request-forms";

/**
 * "Waiting for your Spotify export" (#19): shown after the user said they requested it, until
 * they upload the file (#20; "Upload my export" jumps to the upload card) or stop waiting. Includes a calendar reminder to come back.
 */
export function ExportWaiting({ wait, statsUrl }: { wait: ExportWait; statsUrl: string }) {
  return (
    <section aria-labelledby="export-waiting-heading">
      <Card className="border-gold-700 flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-12 shrink-0 items-center justify-center rounded-full border">
              <ClockIcon className="size-6" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 id="export-waiting-heading" className="text-h3 text-foreground">
                Waiting for your Spotify export
              </h2>
              <p className="text-muted text-sm">Requested {daysAgo(wait.daysWaiting)}</p>
            </div>
          </div>
          <Badge variant={wait.overdue ? "crimson" : "gold"}>
            {wait.overdue ? "Taking long" : "In progress"}
          </Badge>
        </div>

        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="border-border bg-surface-raised flex flex-col gap-1 rounded-sm border p-4">
            <dt className="text-eyebrow text-subtle font-semibold uppercase">Requested on</dt>
            <dd className="text-foreground">{formatStatsDate(wait.requestedAt)}</dd>
          </div>
          <div className="border-border bg-surface-raised flex flex-col gap-1 rounded-sm border p-4">
            <dt className="text-eyebrow text-subtle font-semibold uppercase">Expected by</dt>
            <dd className="text-foreground">{formatCalendarDay(wait.expectedBy)} at the latest</dd>
          </div>
        </dl>

        {wait.overdue ? (
          <p className="text-muted text-sm">
            It&apos;s been more than {SPOTIFY_EXPORT_MAX_DAYS} days. Check your spam folder for an
            email from Spotify. Can&apos;t find it, or did the download link expire? Request the
            export again and let us know below.
          </p>
        ) : (
          <p className="text-muted text-sm">
            Spotify emails you a download link as soon as your export is ready. Come back here then
            and upload it to unlock your stats. Don&apos;t forget to confirm Spotify&apos;s first
            email, or the request never starts.
          </p>
        )}

        <div>
          <a href="#spotify-upload" className={buttonClasses()}>
            Upload my export
          </a>
        </div>

        <div className="border-border flex flex-wrap items-start gap-3 border-t pt-6">
          <a
            href={exportReminderHref(wait, statsUrl)}
            download="a7x-spotify-export-reminder.ics"
            className={buttonClasses({ variant: "outline" })}
          >
            <CalendarIcon className="size-4" />
            Add to calendar
          </a>
          <RequestExportForm again variant={wait.overdue ? "primary" : "ghost"} />
          <CancelExportForm />
        </div>
      </Card>
    </section>
  );
}
