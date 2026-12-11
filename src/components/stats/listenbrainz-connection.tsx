"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import {
  disconnectListenBrainz,
  type ListenBrainzSyncResult,
  syncListenBrainz,
} from "@/app/stats/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { RadioIcon } from "@/components/icons";
import { Badge, Button, Card, Modal } from "@/components/ui";
import { requestAchievementCheck } from "@/lib/achievements/achievements";
import type { ListenBrainzStatus } from "@/lib/listenbrainz/connection";
import { LISTENBRAINZ_SETTINGS_URL, listenBrainzProfileUrl } from "@/lib/listenbrainz/listens";
import type { SyncProgress } from "@/lib/listenbrainz/sync";
import { formatStatsDateTime } from "@/lib/stats/export-request";

import { ExternalLink } from "./external-link";
import { ListenBrainzConnectForm } from "./listenbrainz-connect-form";

/** Sync by itself when the page opens and the last sync is older than this. */
export const LISTENBRAINZ_STALE_MS = 6 * 60 * 60 * 1000;
/** While ListenBrainz prepares an export, check back this often. */
const EXPORT_POLL_MS = 30_000;
/** Safety net against a sync that never says "done" (e.g. two tabs racing forever). */
const MAX_STEPS = 2_000;

const numberFormat = new Intl.NumberFormat("en-GB");
const count = (value: number) => numberFormat.format(value);
const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;

type FailureReason = Extract<ListenBrainzSyncResult, { status: "error" }>["reason"];

type SyncState =
  | { step: "idle" }
  | { step: "syncing"; progress: SyncProgress | null; added: number }
  | { step: "done"; added: number }
  | { step: "error"; reason: FailureReason };

const ERROR_MESSAGES: Record<Exclude<FailureReason, "token">, string> = {
  "rate-limited":
    "ListenBrainz asked us to slow down. Plays found so far are saved; try again in a few minutes.",
  unavailable:
    "ListenBrainz isn't answering right now. Plays found so far are saved; try again later.",
  failed: "Syncing didn't work. Plays found so far are saved; please try again.",
  "logged-out": "You're no longer logged in. Log in again and retry.",
};

function progressLabel(progress: SyncProgress | null, importing: boolean): string {
  if (!progress) return importing ? "Importing your ListenBrainz history…" : "Syncing new plays…";
  switch (progress.phase) {
    case "importing":
    case "importing-export":
      return progress.total
        ? `Importing your ListenBrainz history: ${count(Math.min(progress.done, progress.total))} of ${count(progress.total)} listens`
        : "Importing your ListenBrainz history…";
    case "preparing":
      return progress.note
        ? `ListenBrainz is preparing your history: ${progress.note}`
        : "ListenBrainz is preparing your history…";
    case "syncing":
      return "Syncing new plays…";
  }
}

/**
 * "Your ListenBrainz" card (#22; Settings > Listening data since #41, on /stats while locked): who's connected, the first import with progress
 * (for big histories first a wait while ListenBrainz prepares an export), last sync, "Sync now"
 * and "Disconnect". The sync runs in steps (`syncListenBrainz`) and starts by itself when the
 * import isn't finished or the last sync is stale; the daily cron does the same for everyone.
 * After plays were added the page refreshes, which unlocks /stats after a first import.
 */
export function ListenBrainzConnection({
  status,
  hasData,
}: {
  status: ListenBrainzStatus;
  /** The user has plays, so /stats is unlocked. */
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

  const tokenInvalid =
    status.error === "token_invalid" || (sync.step === "error" && sync.reason === "token");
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
          const result = await syncListenBrainz();
          if (!mounted.current) return;
          if (result.status === "not-connected") {
            router.refresh();
            setSync({ step: "idle" });
            return;
          }
          added += result.added;
          if (result.status === "error") {
            setSync({ step: "error", reason: result.reason });
            if (added > 0 || result.reason === "token") router.refresh();
            return;
          }
          if (result.status === "done") {
            setSync({ step: "done", added });
            // New plays can complete an album run (#48).
            if (added > 0) requestAchievementCheck({ scope: "listening" });
            router.refresh();
            return;
          }
          setSync({ step: "syncing", progress: result.progress, added });
          if (result.status === "waiting") {
            await new Promise((resolve) => setTimeout(resolve, EXPORT_POLL_MS));
            if (!mounted.current) return;
          }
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
    status.error !== "token_invalid" &&
      (status.importing || status.progress !== null || !status.lastSyncedAt),
  );
  const lastSyncedAt = status.lastSyncedAt;
  useEffect(() => {
    mounted.current = true;
    const stale =
      lastSyncedAt !== null && Date.now() - Date.parse(lastSyncedAt) > LISTENBRAINZ_STALE_MS;
    if (autoStart.current || (stale && status.error !== "token_invalid")) {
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
    const result = await disconnectListenBrainz();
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
  const preparing = progress?.phase === "preparing";
  const bar =
    progress &&
    (progress.phase === "importing" || progress.phase === "importing-export") &&
    progress.total
      ? { value: Math.min(progress.done, progress.total), max: progress.total }
      : null;

  return (
    <Card className="flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-11 shrink-0 items-center justify-center rounded-full border [&>svg]:size-5">
          <RadioIcon />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="listenbrainz-heading" className="text-h3 text-foreground">
              Your ListenBrainz
            </h2>
            {tokenInvalid && <Badge variant="crimson">Reconnect needed</Badge>}
          </div>
          <p className="text-muted text-sm">
            Connected as{" "}
            <ExternalLink href={listenBrainzProfileUrl(status.username)}>
              {status.username}
            </ExternalLink>
          </p>
        </div>
      </div>

      {tokenInvalid ? (
        <FormAlert>
          <p>
            ListenBrainz doesn&apos;t accept your token anymore (it was reset, or the account
            changed). Paste your current token from{" "}
            <ExternalLink href={LISTENBRAINZ_SETTINGS_URL}>ListenBrainz settings</ExternalLink> to
            keep your stats updating; nothing you already synced is lost.
          </p>
          <ListenBrainzConnectForm submitLabel="Reconnect" />
        </FormAlert>
      ) : (
        <>
          {(syncing || importing) && (
            <div className="flex w-full max-w-md flex-col gap-3">
              <p id={statusId} role="status" className="text-foreground text-sm font-medium">
                {progressLabel(progress, importing)}
              </p>
              <progress
                aria-labelledby={statusId}
                value={bar?.value}
                max={bar?.max}
                className="[&::-moz-progress-bar]:bg-gold-400 [&::-webkit-progress-bar]:bg-ink-800 [&::-webkit-progress-value]:bg-gold-400 h-2 w-full overflow-hidden rounded-full"
              />
              {syncing && sync.added > 0 && (
                <p className="text-muted text-sm">
                  {plural(sync.added, "Avenged Sevenfold play", "Avenged Sevenfold plays")} found so
                  far.
                </p>
              )}
              {preparing ? (
                <p className="text-subtle text-xs">
                  Big histories come as an export that ListenBrainz builds first. That can take a
                  while; you can leave this page, we import it as soon as it&apos;s ready.
                </p>
              ) : (
                importing && (
                  <p className="text-subtle text-xs">
                    You can leave this page: the import continues when you come back, and every
                    night.
                  </p>
                )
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
                    : "Your ListenBrainz is connected, but it has no Avenged Sevenfold plays yet. Play something and it shows up here after the next sync."}
              </p>
            </FormAlert>
          )}

          {sync.step === "error" && sync.reason !== "token" && (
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
          label="Plays from ListenBrainz"
          value={plural(status.playsImported, "Avenged Sevenfold play", "Avenged Sevenfold plays")}
        />
      </dl>

      <div className="flex flex-wrap gap-3">
        {!tokenInvalid && (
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
        title="Disconnect ListenBrainz?"
        description="We stop syncing, forget your token and remove every play that came from ListenBrainz. Plays from your Spotify file stay."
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
              ? `That's ${plural(status.playsImported, "play", "plays")} from ListenBrainz. `
              : ""}
            Your listens on ListenBrainz itself stay where they are. To be extra safe you can reset
            your token in{" "}
            <ExternalLink href={LISTENBRAINZ_SETTINGS_URL}>ListenBrainz settings</ExternalLink>{" "}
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
