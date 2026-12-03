import type { ReactNode } from "react";

import {
  LISTENBRAINZ_MUSIC_SERVICES_URL,
  LISTENBRAINZ_SETTINGS_URL,
  LISTENBRAINZ_SIGNUP_URL,
} from "@/lib/listenbrainz/listens";

import { ExternalLink } from "./external-link";
import { Step, Steps } from "./steps";

/**
 * What ListenBrainz gives you and how to set it up (#22; was Last.fm in #19). The last step
 * holds `connect`: the token form, a log-in link, or "connected".
 */
export function ListenBrainzSteps({ connect }: { connect: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted text-sm">
        ListenBrainz is a free, open-source service that keeps a list of every song you play (a
        &ldquo;listen&rdquo;). Link it to Spotify and your stats here update by themselves. Minutes
        are estimated from the number of plays and each song&apos;s length.
      </p>
      <Steps>
        <Step number={1} title="Create a ListenBrainz account">
          <p>
            <ExternalLink href={LISTENBRAINZ_SIGNUP_URL}>Sign in on ListenBrainz</ExternalLink> with
            a MusicBrainz account. Both are free.
          </p>
        </Step>
        <Step number={2} title="Link Spotify to ListenBrainz">
          <p>
            Open{" "}
            <ExternalLink href={LISTENBRAINZ_MUSIC_SERVICES_URL}>
              ListenBrainz settings → Connect services
            </ExternalLink>{" "}
            and connect <span className="text-foreground">Spotify</span> so it records your
            listening. It only records from that moment on; for older plays, upload your Spotify
            history too.
          </p>
        </Step>
        <Step number={3} title="Connect ListenBrainz here">
          <div className="flex flex-col gap-3">
            <p>
              Copy your <span className="text-foreground">user token</span> from{" "}
              <ExternalLink href={LISTENBRAINZ_SETTINGS_URL}>ListenBrainz settings</ExternalLink>{" "}
              and paste it below. It proves the account is yours. We import your full history right
              away and add new plays every day.
            </p>
            <div className="flex flex-wrap items-center gap-3">{connect}</div>
          </div>
        </Step>
      </Steps>
      <p className="text-muted text-sm">
        <span className="text-foreground">Best of both:</span> upload your Spotify file for your
        full history and connect ListenBrainz to keep it up to date. Plays are never counted twice.
      </p>
    </div>
  );
}
