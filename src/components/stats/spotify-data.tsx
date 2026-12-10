import type { SpotifyImportInfo } from "@/lib/stats/access";
import { cn } from "@/lib/cn";
import { formatStatsDate } from "@/lib/stats/export-request";

import { SpotifyExportSteps } from "./spotify-export-guide";

/**
 * "Your Spotify data" (#21; on Settings > Listening data since #41): how far the uploaded data reaches, when
 * the last upload happened, and how to get a newer export. The upload itself sits right below
 * (`SpotifyUpload` with `variant="update"`).
 * With ListenBrainz connected, `listenBrainzFrom` (#23, from `listening_coverage`) says from which
 * day ListenBrainz plays count; before that the file is leading.
 */
export function SpotifyDataStatus({
  spotifyImport,
  listenBrainzFrom = null,
}: {
  spotifyImport: SpotifyImportInfo | null;
  listenBrainzFrom?: string | null;
}) {
  const handover = spotifyImport && listenBrainzFrom ? new Date(listenBrainzFrom) : null;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 id="spotify-data-heading" className="text-h3 text-foreground">
          Your Spotify data
        </h2>
        <p className="text-muted text-sm">
          {spotifyImport
            ? "Your stats run up to the end of your latest Spotify export. Request a new export now and then and upload it here to keep them current."
            : "You haven't finished a Spotify upload yet. Upload your export below to add your full listening history."}
        </p>
        {handover && (
          <p className="text-muted text-sm">
            ListenBrainz takes over from {formatStatsDate(handover)}. Plays before that come from
            your Spotify file only, so nothing is counted twice.
          </p>
        )}
      </div>

      {spotifyImport && (
        <dl className={cn("grid gap-4 sm:grid-cols-2", handover && "lg:grid-cols-3")}>
          <StatusTile
            label="Data up to"
            value={formatStatsDate(new Date(spotifyImport.exportEndDate))}
          />
          <StatusTile
            label="Last uploaded"
            value={formatStatsDate(new Date(spotifyImport.uploadedAt))}
          />
          {handover && <StatusTile label="ListenBrainz from" value={formatStatsDate(handover)} />}
        </dl>
      )}

      <details className="group">
        <summary className="text-gold-300 hover:text-gold-200 cursor-pointer text-sm font-medium underline underline-offset-4">
          How to request a new export
        </summary>
        <div className="flex flex-col gap-6 pt-6">
          <p className="text-muted text-sm">
            Same steps as the first time. Spotify always sends your full history, so a new export
            includes everything you already uploaded plus what you played since.
          </p>
          <SpotifyExportSteps />
        </div>
      </details>
    </div>
  );
}

function StatusTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-border bg-surface-raised flex flex-col gap-1 rounded-sm border p-4">
      <dt className="text-eyebrow text-subtle font-semibold uppercase">{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}
