"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { disconnectLastfm, type LastfmSyncResult, syncLastfm } from "@/app/stats/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { RadioIcon } from "@/components/icons";
import { Badge, Button, buttonClasses, Card, Modal } from "@/components/ui";
import type { LastfmStatus } from "@/lib/lastfm/connection";
import { lastfmProfileUrl } from "@/lib/lastfm/recent-tracks";
import { formatStatsDateTime, LASTFM_APPLICATIONS_URL } from "@/lib/stats/export-request";

import { ExternalLink } from "./external-link";

/** Sync by itself when the page opens and the last sync is older than this. */
export const LASTFM_STALE_MS = 6 * 60 * 60 * 1000;
/** Safety net against a sync that never says "done" (e.g. two tabs racing forever). */
const MAX_STEPS = 2_000;

export const LASTFM_CONNECT_HREF = "/stats/lastfm/connect";

const numberFormat = new Intl.NumberFormat("en-GB");
const count = (value: number) => numberFormat.format(value);
const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;

type SyncState =
  | { step: "idle" }
  | { step: "syncing"; progress: { done: number; total: number } | null; added: number }
  | { step: "done"; added: number }
  | { step: "error"; reason: Extract<LastfmSyncResult, { status: "error" }>["reason"] };

const ERROR_MESSAGES: Record<
  Exclude<Extract<SyncState, { step: "error" }>["reason"], "session">,
  string
> = {
  "rate-limited":
    "Last.fm asked us to slow down. Plays found so far are saved; try again in a few minutes.",
  unavailable: "Last.fm isn't answering right now. Plays found so far are saved; try again later.",
  failed: "Syncing didn't work. Plays found so far are saved; please try again.",
  "logged-out": "You're no longer logged in. Log in again and retry.",
};

/**
 * "Your Last.fm" card on /stats (#22): who's connected, the full history import with a progress
 * bar, last sync, "Sync now" and "Disconnect". The sync runs in steps (`syncLastfm`, a few pages
 * per call) and starts by itself when the import isn't finished or the last sync is stale; the
 * daily cron does the same for everyone. After plays were added the page refreshes, which
 * unlocks /stats after a first import.
 */
export function LastfmConnection({
  status,
  hasData,
}: {
  status: LastfmStatus;
  /** /stats is already unlocked. */
  hasData: boolean;
}) {
  const router = useRouter();
  const statusId = useId();
  const [sync, setSync] = useState<SyncState>({ step: "idle" });
  const [confirming, setConfirming] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);

  const sessionExpired =
    status.error === "session_expired" || (sync.step === "error" && sync.reason === "session");
  const syncing = sync.step === "syncing";

  // Each run gets an id; the loop starts in an effect once "Syncing…" is on screen. Calling the
  // server action in the same tick as `setSync` keeps React from showing the syncing state until
  // the first action returns (the update gets tied to the action's transition).
  const [runId, setRunId] = useState(0);

  const startSync = useCallback(() => {
    if (running.current) return;
    running.current = true;
    setSync({ step: "syncing", progress: status.progress, added: 0 });
    setRunId((id) => id + 1);
  }, [status.progress]);

  useEffect(() => {
    if (runId === 0) return;
    let added = 0;
    (async () => {
      try {
        for (let steps = 0; steps < MAX_STEPS; steps++) {
          const result = await syncLastfm();
          if (!mounted.current) return;
          if (result.status === "not-connected") {
            router.refresh();
            setSync({ step: "idle" });
            return;
          }
          added += result.added;
          if (result.status === "error") {
            setSync({ step: "error", reason: result.reason });
            if (added > 0) router.refresh();
            return;
          }
          if (result.status === "done") {
            setSync({ step: "done", added });
            router.refresh();
            return;
          }
          setSync({ step: "syncing", progress: result.progress, added });
        }
        setSync({ step: "error", reason: "failed" });
      } catch {
        if (mounted.current) setSync({ step: "error", reason: "failed" });
      } finally {
        running.current = false;
      }
    })();
  }, [runId, router]);

  // Continue an unfinished import or refresh stale data when the page opens.
  const autoStart = useRef(
    status.error !== "session_expired" &&
      (status.importing || status.progress !== null || !status.lastSyncedAt),
  );
  const lastSyncedAt = status.lastSyncedAt;
  useEffect(() => {
    mounted.current = true;
    const stale = lastSyncedAt !== null && Date.now() - Date.parse(lastSyncedAt) > LASTFM_STALE_MS;
    if (autoStart.current || (stale && status.error !== "session_expired")) {
      autoStart.current = false;
      startSync();
    }
    return () => {
      mounted.current = false;
    };
    // Only on mount: later status changes come from our own refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onDisconnect() {
    setDisconnecting(true);
    setDisconnectError(null);
    const result = await disconnectLastfm();
    if (!mounted.current) return;
    setDisconnecting(false);
    if (result.status === "error") {
      setDisconnectError(result.message);
      return;
    }
    setConfirming(false);
    router.refresh();
  }

  const importing = status.importing && sync.step !== "done";
  const progress = syncing ? sync.progress : status.progress;

  return (
    <Card className="flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-11 shrink-0 items-center justify-center rounded-full border [&>svg]:size-5">
          <RadioIcon />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="lastfm-heading" className="text-h3 text-foreground">
              Your Last.fm
            </h2>
            {sessionExpired ? (
              <Badge variant="crimson">Reconnect needed</Badge>
            ) : (
              <Badge variant="gold">Connected</Badge>
            )}
          </div>
          <p className="text-muted text-sm">
            Connected as{" "}
            <ExternalLink href={lastfmProfileUrl(status.username)}>{status.username}</ExternalLink>.
            New Avenged Sevenfold plays are added automatically every day. Minutes are an estimate:
            plays × song length.
          </p>
        </div>
      </div>

      {sessionExpired ? (
        <FormAlert>
          <p>
            Last.fm doesn&apos;t accept our connection anymore (access was removed on Last.fm, or
            the account changed). Connect again to keep your stats updating; nothing you already
            synced is lost.
          </p>
          <div>
            <a href={LASTFM_CONNECT_HREF} className={buttonClasses({ size: "sm" })}>
              Reconnect Last.fm
            </a>
          </div>
        </FormAlert>
      ) : (
        <>
          {(syncing || importing) && (
            <div className="flex w-full max-w-md flex-col gap-3">
              <p id={statusId} role="status" className="text-foreground text-sm font-medium">
                {importing
                  ? progress
                    ? `Importing your Last.fm history: page ${count(Math.min(progress.done + 1, progress.total))} of ${count(progress.total)}`
                    : "Importing your Last.fm history…"
                  : progress
                    ? `Syncing new plays: page ${count(Math.min(progress.done + 1, progress.total))} of ${count(progress.total)}`
                    : "Syncing new plays…"}
              </p>
              <progress
                aria-labelledby={statusId}
                value={progress?.done ?? undefined}
                max={progress?.total ?? undefined}
                className="[&::-moz-progress-bar]:bg-gold-400 [&::-webkit-progress-bar]:bg-ink-800 [&::-webkit-progress-value]:bg-gold-400 h-2 w-full overflow-hidden rounded-full"
              />
              {syncing && sync.added > 0 && (
                <p className="text-muted text-sm">
                  {plural(sync.added, "Avenged Sevenfold play", "Avenged Sevenfold plays")} found so
                  far.
                </p>
              )}
              {importing && (
                <p className="text-subtle text-xs">
                  Big histories take a few minutes. You can leave this page: the import continues
                  when you come back, and every night.
                </p>
              )}
            </div>
          )}

          {sync.step === "done" && (
            <FormAlert tone="success">
              <p>
                {sync.added > 0
                  ? `Up to date: ${plural(sync.added, "new Avenged Sevenfold play", "new Avenged Sevenfold plays")} added.`
                  : hasData || status.playsImported > 0
                    ? "Up to date: no new Avenged Sevenfold plays since the last sync."
                    : "Your Last.fm is connected, but it has no Avenged Sevenfold plays yet. Play something and it shows up here after the next sync."}
              </p>
            </FormAlert>
          )}

          {sync.step === "error" && sync.reason !== "session" && (
            <FormAlert>
              <p>{ERROR_MESSAGES[sync.reason]}</p>
            </FormAlert>
          )}
          {sync.step === "idle" && status.error === "failed" && (
            <FormAlert tone="info">
              <p>The last sync didn&apos;t finish. It tries again by itself, or press Sync now.</p>
            </FormAlert>
          )}
        </>
      )}

      <dl className="grid gap-4 sm:grid-cols-2">
        <StatusTile
          label="Last synced"
          value={
            status.lastSyncedAt ? formatStatsDateTime(new Date(status.lastSyncedAt)) : "Not yet"
          }
        />
        <StatusTile
          label="Plays from Last.fm"
          value={plural(status.playsImported, "Avenged Sevenfold play", "Avenged Sevenfold plays")}
        />
      </dl>

      <div className="flex flex-wrap gap-3">
        {!sessionExpired && (
          <Button size="sm" onClick={startSync} disabled={syncing}>
            {syncing ? "Syncing…" : "Sync now"}
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setDisconnectError(null);
            setConfirming(true);
          }}
        >
          Disconnect
        </Button>
      </div>

      <Modal
        open={confirming}
        onClose={() => {
          if (!disconnecting) setConfirming(false);
        }}
        title="Disconnect Last.fm?"
        description="We stop syncing and remove every play that came from Last.fm. Plays from your Spotify file stay."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={disconnecting}>
              Keep it connected
            </Button>
            <Button variant="danger" onClick={() => void onDisconnect()} disabled={disconnecting}>
              {disconnecting ? "Disconnecting…" : "Disconnect"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 text-sm">
          <p className="text-muted">
            {status.playsImported > 0
              ? `That's ${plural(status.playsImported, "play", "plays")} from Last.fm. `
              : ""}
            To also remove our access on Last.fm itself, open{" "}
            <ExternalLink href={LASTFM_APPLICATIONS_URL}>
              Last.fm settings → Applications
            </ExternalLink>{" "}
            afterwards. You can connect again any time.
          </p>
          {disconnectError && (
            <FormAlert>
              <p>{disconnectError}</p>
            </FormAlert>
          )}
        </div>
      </Modal>
    </Card>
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
