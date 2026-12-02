import type { ReactNode } from "react";

import { LASTFM_APPLICATIONS_URL, LASTFM_SIGNUP_URL } from "@/lib/stats/export-request";

import { ExternalLink } from "./external-link";
import { Step, Steps } from "./steps";

/**
 * What Last.fm gives you and how to link Spotify to it (#19). The last step holds `connect`: the
 * "Connect Last.fm" button, a log-in link, or "connected" (#22).
 */
export function LastfmSteps({ connect }: { connect: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted text-sm">
        Last.fm keeps a list of every song you play (a &ldquo;scrobble&rdquo;). Once it&apos;s
        linked, your stats update by themselves. It only knows what you played after you linked it,
        unless you already used Last.fm before. Minutes are estimated from the number of plays and
        each song&apos;s length.
      </p>
      <Steps>
        <Step number={1} title="Log in to Last.fm">
          <p>
            No account yet? <ExternalLink href={LASTFM_SIGNUP_URL}>Sign up on Last.fm</ExternalLink>
            , it&apos;s free.
          </p>
        </Step>
        <Step number={2} title="Link Spotify to Last.fm">
          <p>
            Open{" "}
            <ExternalLink href={LASTFM_APPLICATIONS_URL}>
              Last.fm settings → Applications
            </ExternalLink>{" "}
            and click <span className="text-foreground">Connect</span> next to{" "}
            <span className="text-foreground">Spotify Scrobbling</span>, then allow access.
            Everything you play on Spotify, on any device, now shows up on Last.fm.
          </p>
        </Step>
        <Step number={3} title="Connect Last.fm here">
          <div className="flex flex-col gap-3">
            <p>
              You&apos;ll go to Last.fm to allow access, then come back here. We import your full
              Last.fm history right away and add new plays every day.
            </p>
            <div className="flex flex-wrap items-center gap-3">{connect}</div>
          </div>
        </Step>
      </Steps>
      <p className="text-muted text-sm">
        <span className="text-foreground">Best of both:</span> upload your Spotify file for your
        full history and connect Last.fm to keep it up to date. Plays are never counted twice.
      </p>
    </div>
  );
}
