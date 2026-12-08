import { AlertIcon } from "@/components/icons";
import { Badge, EmptyState } from "@/components/ui";
import { deletePlays, fixListenBrainz, syncListenBrainzNow } from "@/app/dev/user-actions";
import { formatDevDate } from "@/lib/dev/format";
import {
  getDevUserDetails,
  PLAY_SOURCE_LABELS,
  type DevListenBrainz,
  type PlaySource,
} from "@/lib/dev/user-details";

import { DevActionButton } from "./dev-action";
import { DevSection } from "./dev-section";

const SOURCES: PlaySource[] = ["spotify_file", "listenbrainz", "lastfm"];

function count(n: number, one: string, many: string) {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/** Plain-language state of a ListenBrainz connection for the panel. */
function listenBrainzState(lb: DevListenBrainz): { label: string; tone: "ok" | "busy" | "error" } {
  if (lb.syncError === "token_invalid") {
    return { label: "Token doesn't work: they need to connect again", tone: "error" };
  }
  if (lb.syncError === "failed") return { label: "Last sync failed", tone: "error" };
  if (lb.syncMode === "export") {
    return lb.exportStatus === "completed"
      ? { label: `Importing export (${lb.exportMonth ?? "starting"})`, tone: "busy" }
      : {
          label: `Waiting for ListenBrainz export #${lb.exportId ?? "?"} (${lb.exportStatus ?? "unknown"})`,
          tone: "busy",
        };
  }
  if (lb.syncMode === "paged") {
    return lb.syncedUntil === null
      ? {
          label: `First import: ${lb.syncDone.toLocaleString("en-US")}${lb.syncTotal !== null ? ` of ${lb.syncTotal.toLocaleString("en-US")}` : ""} listens`,
          tone: "busy",
        }
      : { label: "Syncing new listens", tone: "busy" };
  }
  return lb.syncedUntil
    ? { label: "Up to date", tone: "ok" }
    : { label: "Not imported yet", tone: "busy" };
}

/**
 * "Listening data" on the user page (#34, owner + devs): plays per source, the Spotify upload
 * history, the ListenBrainz sync state with its fixes, and deleting or redoing plays per source.
 * Reads cookies; render inside <Suspense>.
 */
export async function DevListeningSection({ userId, name }: { userId: string; name: string }) {
  const result = await getDevUserDetails(userId);
  if (result.status !== "ok") {
    return (
      <DevSection id="listening" title="Listening data">
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the listening data"
          description="Something went wrong, or your role was changed. Try again in a moment."
        />
      </DevSection>
    );
  }

  const d = result.details;
  const plays = new Map(d.plays.map((summary) => [summary.source, summary]));
  const lb = d.listenBrainz;
  const lbState = lb ? listenBrainzState(lb) : null;

  return (
    <DevSection
      id="listening"
      title="Listening data"
      description="Where their stats come from. Deleting plays can't be undone; every action is written to the audit log."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <caption className="sr-only">Plays per source</caption>
          <thead className="text-subtle text-xs">
            <tr>
              <th scope="col" className="py-2 pr-4 font-medium">
                Source
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Plays
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                First play
              </th>
              <th scope="col" className="py-2 font-medium">
                Last play
              </th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {SOURCES.filter((source) => source !== "lastfm" || plays.has("lastfm")).map(
              (source) => {
                const summary = plays.get(source);
                return (
                  <tr key={source}>
                    <th scope="row" className="text-foreground py-2 pr-4 font-medium">
                      {PLAY_SOURCE_LABELS[source]}
                    </th>
                    <td className="text-foreground py-2 pr-4">
                      {(summary?.count ?? 0).toLocaleString("en-US")}
                    </td>
                    <td className="text-muted py-2 pr-4">{formatDevDate(summary?.first, "–")}</td>
                    <td className="text-muted py-2">{formatDevDate(summary?.last, "–")}</td>
                  </tr>
                );
              },
            )}
          </tbody>
        </table>
      </div>

      <div className="border-border flex flex-col gap-3 border-t pt-5">
        <h3 className="text-foreground text-sm font-semibold">Spotify file</h3>
        {d.spotifyExportRequestedAt && (
          <p className="text-muted text-sm">
            Said they requested their Spotify export on {formatDevDate(d.spotifyExportRequestedAt)}.
          </p>
        )}
        {d.imports.length === 0 ? (
          <p className="text-muted text-sm">No uploads.</p>
        ) : (
          <>
            <ul aria-label="Spotify uploads" className="text-muted flex flex-col gap-1 text-sm">
              {d.imports.map((item) => (
                <li key={item.id}>
                  {formatDevDate(item.uploadedAt)}: data up to {formatDevDate(item.exportEndDate)},{" "}
                  {count(item.playsImported, "new play", "new plays")}
                </li>
              ))}
            </ul>
            {d.importCount > d.imports.length && (
              <p className="text-subtle text-xs">
                Showing the latest {d.imports.length} of {d.importCount} uploads.
              </p>
            )}
          </>
        )}
        {(plays.has("spotify_file") || d.imports.length > 0) && (
          <DevActionButton
            action={deletePlays.bind(null, userId, "spotify_file", false)}
            variant="danger"
            confirm={{
              title: `Delete ${name}'s Spotify plays?`,
              description: `Deletes ${count(plays.get("spotify_file")?.count ?? 0, "play", "plays")} from their Spotify file and the upload history. The file isn't stored, so to redo it they upload it again.`,
              confirmLabel: "Delete Spotify plays",
              danger: true,
            }}
          >
            Delete Spotify plays
          </DevActionButton>
        )}
      </div>

      <div className="border-border flex flex-col gap-3 border-t pt-5">
        <h3 className="text-foreground text-sm font-semibold">ListenBrainz</h3>
        {!lb || !lbState ? (
          <p className="text-muted text-sm">Not connected.</p>
        ) : (
          <>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-subtle">Account</dt>
              <dd className="text-foreground break-all">{lb.username}</dd>
              <dt className="text-subtle">Status</dt>
              <dd>
                <Badge
                  variant={
                    lbState.tone === "error"
                      ? "crimson"
                      : lbState.tone === "ok"
                        ? "success"
                        : "gold"
                  }
                >
                  {lbState.label}
                </Badge>
              </dd>
              {lb.exportProgress && lb.syncMode === "export" && (
                <>
                  <dt className="text-subtle">ListenBrainz says</dt>
                  <dd className="text-muted">{lb.exportProgress}</dd>
                </>
              )}
              <dt className="text-subtle">Connected</dt>
              <dd className="text-muted">{formatDevDate(lb.connectedAt)}</dd>
              <dt className="text-subtle">Last synced</dt>
              <dd className="text-muted">{formatDevDate(lb.lastSyncedAt)}</dd>
              <dt className="text-subtle">Everything up to</dt>
              <dd className="text-muted">{formatDevDate(lb.syncedUntil, "Not yet")}</dd>
              <dt className="text-subtle">Plays imported</dt>
              <dd className="text-muted">{lb.playsImported.toLocaleString("en-US")}</dd>
            </dl>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
              <DevActionButton action={syncListenBrainzNow.bind(null, userId)}>
                Sync now
              </DevActionButton>
              {(lb.syncMode !== null || lb.syncError !== null) && (
                <DevActionButton
                  action={fixListenBrainz.bind(null, userId, "reset_run")}
                  confirm={{
                    title: "Reset the running sync?",
                    description:
                      "Drops the current run (a stuck export, a paged import) and clears the error. Plays already imported stay; the next sync starts a fresh run.",
                    confirmLabel: "Reset sync",
                  }}
                >
                  Reset stuck sync
                </DevActionButton>
              )}
              {lb.syncError !== null && (
                <DevActionButton action={fixListenBrainz.bind(null, userId, "clear_error")}>
                  Clear sync error
                </DevActionButton>
              )}
            </div>
          </>
        )}
        {(lb || plays.has("listenbrainz")) && (
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
            {lb && (
              <DevActionButton
                action={deletePlays.bind(null, userId, "listenbrainz", true)}
                variant="danger"
                confirm={{
                  title: `Import ${name}'s ListenBrainz plays again?`,
                  description: `Deletes ${count(plays.get("listenbrainz")?.count ?? 0, "play", "plays")} from ListenBrainz and starts over: the next sync imports their whole history again.`,
                  confirmLabel: "Delete and import again",
                  danger: true,
                }}
              >
                Redo ListenBrainz plays
              </DevActionButton>
            )}
            <DevActionButton
              action={deletePlays.bind(null, userId, "listenbrainz", false)}
              variant="danger"
              confirm={{
                title: `Delete ${name}'s ListenBrainz plays?`,
                description: `Deletes ${count(plays.get("listenbrainz")?.count ?? 0, "play", "plays")}. Plays up to the last sync don't come back; new listens still sync.`,
                confirmLabel: "Delete ListenBrainz plays",
                danger: true,
              }}
            >
              Delete ListenBrainz plays
            </DevActionButton>
          </div>
        )}
      </div>

      {(plays.has("lastfm") || d.lastfm) && (
        <div className="border-border flex flex-col gap-3 border-t pt-5">
          <h3 className="text-foreground text-sm font-semibold">Last.fm (old)</h3>
          <p className="text-muted text-sm">
            Left over from before the switch to ListenBrainz
            {d.lastfm ? ` (account ${d.lastfm.username})` : ""}.
          </p>
          {plays.has("lastfm") && (
            <DevActionButton
              action={deletePlays.bind(null, userId, "lastfm", false)}
              variant="danger"
              confirm={{
                title: `Delete ${name}'s Last.fm plays?`,
                description: `Deletes ${count(plays.get("lastfm")?.count ?? 0, "play", "plays")} from the old Last.fm import.`,
                confirmLabel: "Delete Last.fm plays",
                danger: true,
              }}
            >
              Delete Last.fm plays
            </DevActionButton>
          )}
        </div>
      )}
    </DevSection>
  );
}
