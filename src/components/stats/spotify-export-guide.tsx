import { SPOTIFY_EXPORT_MAX_DAYS, SPOTIFY_PRIVACY_URL } from "@/lib/stats/export-request";

import { ExternalLink } from "./external-link";
import { Step, Steps } from "./steps";

/**
 * How to request the Spotify Extended Streaming History (#19). Steps checked against Spotify's
 * privacy page on 2026-12-01: Account privacy -> "Download your data" -> tick "Extended
 * streaming history" -> request -> confirm by email -> wait up to 30 days.
 */
export function SpotifyExportSteps() {
  return (
    <Steps>
      <Step number={1} title="Open your Spotify account privacy page">
        <p>
          Go to <ExternalLink href={SPOTIFY_PRIVACY_URL}>Spotify account privacy</ExternalLink> in a
          web browser (phone or computer) and log in. The Spotify app itself can&apos;t do this.
        </p>
      </Step>
      <Step number={2} title="Tick “Extended streaming history”">
        <p>
          Scroll down to <span className="text-foreground">Download your data</span> and tick{" "}
          <span className="text-foreground">Extended streaming history</span>. That&apos;s the one
          with every play since you created your account. The regular{" "}
          <span className="text-foreground">Account data</span> only covers the last year, so you
          can leave it unticked.
        </p>
      </Step>
      <Step number={3} title="Request it and confirm the email">
        <p>
          Click the request button. Spotify sends you an email straight away: open it and confirm
          the request, otherwise nothing happens.
        </p>
      </Step>
      <Step number={4} title={`Wait for Spotify (up to ${SPOTIFY_EXPORT_MAX_DAYS} days)`}>
        <p>
          Spotify says preparing the extended history can take up to {SPOTIFY_EXPORT_MAX_DAYS} days;
          it&apos;s often quicker. You&apos;ll get an email with a download link when it&apos;s
          ready.
        </p>
      </Step>
      <Step number={5} title="Download the ZIP and upload it here">
        <p>
          Download the file from Spotify&apos;s email soon, the link only works for a limited time.
          Then come back to this page and upload the ZIP as it is (or the{" "}
          <code className="text-foreground text-xs">Streaming_History_Audio_*.json</code> files
          inside it). Only your Avenged Sevenfold plays are kept.
        </p>
      </Step>
    </Steps>
  );
}
