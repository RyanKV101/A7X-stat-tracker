import { FormAlert } from "@/components/auth/form-alert";
import { buttonClasses } from "@/components/ui";
import type { LastfmNotice } from "@/lib/lastfm/connect-cookie";

import { LASTFM_CONNECT_HREF } from "./lastfm-connection";

/** Outcome of the Last.fm connect flow (#22), from `/stats?lastfm=<notice>`. */
export function LastfmNoticeAlert({ notice }: { notice: LastfmNotice }) {
  if (notice === "connected") {
    return (
      <FormAlert tone="success">
        <p>Last.fm is connected. We&apos;re importing your history now.</p>
      </FormAlert>
    );
  }
  const message =
    notice === "expired"
      ? "That Last.fm link expired or was opened in another browser. Please connect again."
      : notice === "unavailable"
        ? "Connecting Last.fm isn't available right now. Please try again later."
        : "Connecting Last.fm didn't work. Please try again.";
  return (
    <FormAlert>
      <p>{message}</p>
      {notice !== "unavailable" && (
        <div>
          <a href={LASTFM_CONNECT_HREF} className={buttonClasses({ size: "sm" })}>
            Connect Last.fm
          </a>
        </div>
      )}
    </FormAlert>
  );
}
