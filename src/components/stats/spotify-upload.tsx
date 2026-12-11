"use client";

import Link from "@/components/link";
import { usePathname, useRouter } from "next/navigation";
import { type DragEvent, type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";

import { finishSpotifyImport, importSpotifyPlays } from "@/app/stats/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { UploadIcon } from "@/components/icons";
import { Button, buttonClasses, Card } from "@/components/ui";
import { requestAchievementCheck } from "@/lib/achievements/achievements";
import { cn } from "@/lib/cn";
import { formatStatsDate } from "@/lib/stats/export-request";
import { readSpotifyExport } from "@/lib/stats/read-export";
import {
  batches,
  type CollectedHistory,
  createSongMatcher,
  type ExportEndChange,
  exportEndChange,
  type MatchableSong,
} from "@/lib/stats/spotify-history";

type Summary = {
  added: number;
  alreadyThere: number;
  history: CollectedHistory;
  /** How "data up to" moved, decided when the upload finished (#21). */
  endChange: ExportEndChange;
};

/**
 * `first`: the locked page, unlocking with a first export (#20).
 * `update`: the unlocked page, adding a newer export on top (#21).
 */
export type UploadVariant = "first" | "update";

type UploadState =
  | { step: "idle" }
  | { step: "reading"; done: number; total: number; current: string | null }
  | { step: "saving"; sent: number; total: number }
  | { step: "done"; summary: Summary }
  | { step: "empty"; history: CollectedHistory }
  | { step: "error"; message: string };

const numberFormat = new Intl.NumberFormat("en-GB");
const count = (value: number) => numberFormat.format(value);
const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;

const UNEXPECTED = "Something went wrong while reading your export. Please try again.";

/**
 * Spotify Extended Streaming History upload (#20). The file is read in the browser
 * (`readSpotifyExport`); only the matched Avenged Sevenfold plays are sent, in batches, to
 * `importSpotifyPlays`. Ends with a summary.
 * - `first`: "See my stats" refreshes /stats into its unlocked state (from Settings > Listening
 *   data, #41, it opens /stats).
 * - `update` (#21): a newer export once there is data (Settings > Listening data since #41). Plays that are already stored are skipped
 *   by the database, so only new ones count; the page refreshes right away so "data up to"
 *   updates, while the summary stays. A newer export without new Avenged Sevenfold plays still
 *   moves "data up to" forward. `previousEndDate` = "data up to" before this upload.
 */
export function SpotifyUpload({
  songs,
  variant = "first",
  previousEndDate = null,
}: {
  songs: MatchableSong[];
  variant?: UploadVariant;
  previousEndDate?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const inputId = useId();
  const statusId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<UploadState>({ step: "idle" });
  const [dragging, setDragging] = useState(false);
  const matchSong = useMemo(() => createSongMatcher(songs), [songs]);

  const busy = state.step === "reading" || state.step === "saving";

  // Leaving mid-upload would leave a half import; ask first.
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  // Move focus to the outcome so screen reader and keyboard users land on it.
  useEffect(() => {
    if (state.step === "done" || state.step === "empty" || state.step === "error") {
      resultRef.current?.focus();
    }
  }, [state.step]);

  async function upload(files: File[]) {
    if (busy || files.length === 0) return;
    setState({ step: "reading", done: 0, total: 1, current: null });

    try {
      const read = await readSpotifyExport(files, matchSong, (progress) =>
        setState({ step: "reading", ...progress }),
      );
      if (read.status === "error") {
        setState({ step: "error", message: read.message });
        return;
      }

      const { history } = read;
      const { exportEndDate } = history;
      // A first upload needs at least one play to unlock anything. A newer export without new
      // Avenged Sevenfold plays still tells us the data runs further, so it's recorded (#21).
      if (!exportEndDate || (history.plays.length === 0 && variant === "first")) {
        setState({ step: "empty", history });
        return;
      }

      let added = 0;
      let sent = 0;
      setState({ step: "saving", sent, total: history.plays.length });
      for (const batch of batches(history.plays)) {
        const result = await importSpotifyPlays(batch);
        if (result.status === "error") {
          setState({ step: "error", message: result.message });
          return;
        }
        added += result.added;
        sent += batch.length;
        setState({ step: "saving", sent, total: history.plays.length });
      }

      const finished = await finishSpotifyImport({ exportEndDate, playsImported: added });
      if (finished.status === "error") {
        setState({ step: "error", message: finished.message });
        return;
      }

      setState({
        step: "done",
        summary: {
          added,
          alreadyThere: history.plays.length - added,
          history,
          endChange: exportEndChange(previousEndDate, exportEndDate),
        },
      });
      // New plays can complete an album run (#48).
      if (added > 0) requestAchievementCheck({ scope: "listening" });
      // Update "data up to" on the page; this card keeps its state, so the summary stays.
      if (variant === "update") router.refresh();
    } catch {
      setState({ step: "error", message: UNEXPECTED });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void upload([...event.dataTransfer.files]);
  }

  return (
    <section id="spotify-upload" aria-labelledby="spotify-upload-heading" className="scroll-mt-24">
      <Card className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex flex-col gap-1.5">
          <h2 id="spotify-upload-heading" className="text-h3 text-foreground">
            {variant === "update" ? "Upload a newer export" : "Upload your Spotify export"}
          </h2>
          {variant === "update" && (
            <p className="text-muted text-sm">
              Upload your newest export whenever you like: plays we already have are skipped, so
              nothing is counted twice.
            </p>
          )}
          <p className="text-muted text-sm">
            Pick the ZIP Spotify sent you (
            <span className="text-foreground">my_spotify_data.zip</span>) or the{" "}
            <span className="text-foreground">Streaming_History_Audio</span> JSON files inside it.
            Your file is read right here in your browser: only your Avenged Sevenfold plays (when,
            how long and whether you skipped) are sent to us. Your IP address, country, devices and
            everything else you listened to never leave your device. More in our{" "}
            <Link
              href="/privacy#what"
              className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
            >
              privacy policy
            </Link>
            .
          </p>
        </div>

        {state.step === "done" ? (
          <UploadSummary
            summary={state.summary}
            variant={variant}
            resultRef={resultRef}
            onSeeStats={() => (pathname === "/stats" ? router.refresh() : router.push("/stats"))}
            onUploadAnother={() => setState({ step: "idle" })}
          />
        ) : (
          <>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "flex flex-col items-center gap-4 rounded-lg border border-dashed px-6 py-10 text-center transition-colors",
                dragging
                  ? "border-gold-400 bg-gold-900/40"
                  : "border-border-strong bg-surface-raised",
              )}
            >
              <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-12 items-center justify-center rounded-full border">
                <UploadIcon className="size-5" />
              </div>
              {busy ? (
                <UploadProgress state={state} statusId={statusId} />
              ) : (
                <>
                  <p className="text-foreground font-medium">Drop your export here, or choose it</p>
                  <input
                    ref={inputRef}
                    id={inputId}
                    type="file"
                    multiple
                    accept=".zip,.json,application/zip,application/json"
                    className="sr-only"
                    onChange={(event) => void upload([...(event.target.files ?? [])])}
                  />
                  <label
                    htmlFor={inputId}
                    className={buttonClasses({ className: "cursor-pointer" })}
                  >
                    Choose file
                  </label>
                  <p className="text-subtle text-xs">ZIP or JSON · Extended streaming history</p>
                </>
              )}
            </div>

            {state.step === "error" && (
              <div ref={resultRef} tabIndex={-1} className="outline-none">
                <FormAlert>
                  <p>{state.message}</p>
                </FormAlert>
              </div>
            )}

            {state.step === "empty" && (
              <div ref={resultRef} tabIndex={-1} className="flex flex-col gap-4 outline-none">
                <FormAlert tone="info">
                  <p className="text-foreground font-medium">
                    No Avenged Sevenfold plays we could match
                  </p>
                  <p>
                    We read {plural(state.history.totalEntries, "play", "plays")} but none of them
                    are Avenged Sevenfold songs on our list, so nothing was saved.
                    {state.history.a7xEntries > 0 &&
                      " The Avenged Sevenfold plays we found are of songs we don't track (live versions, for example)."}
                  </p>
                </FormAlert>
                <UnmatchedList history={state.history} />
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
}

function UploadProgress({
  state,
  statusId,
}: {
  state: Extract<UploadState, { step: "reading" | "saving" }>;
  statusId: string;
}) {
  const label =
    state.step === "reading"
      ? state.current
        ? `Reading ${state.current} (file ${Math.min(state.done + 1, state.total)} of ${state.total})`
        : "Opening your export…"
      : `Saving your plays: ${count(state.sent)} of ${count(state.total)}`;
  const value = state.step === "reading" ? state.done : state.sent;

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <p id={statusId} role="status" className="text-foreground text-sm font-medium break-all">
        {label}
      </p>
      <progress
        aria-labelledby={statusId}
        value={value}
        max={state.total}
        className="[&::-moz-progress-bar]:bg-gold-400 [&::-webkit-progress-bar]:bg-ink-800 [&::-webkit-progress-value]:bg-gold-400 h-2 w-full overflow-hidden rounded-full"
      />
      <p className="text-subtle text-xs">Keep this page open until it&apos;s done.</p>
    </div>
  );
}

function UploadSummary({
  summary,
  variant,
  resultRef,
  onSeeStats,
  onUploadAnother,
}: {
  summary: Summary;
  variant: UploadVariant;
  resultRef: RefObject<HTMLDivElement | null>;
  onSeeStats: () => void;
  onUploadAnother: () => void;
}) {
  const { added, alreadyThere, history, endChange } = summary;
  const dataUpTo = formatStatsDate(new Date(endChange.dataUpTo));
  const update = variant === "update";

  const headline = update
    ? added > 0
      ? `${plural(added, "new play", "new plays")} added`
      : "No new plays in this file"
    : `${plural(added, "play", "plays")} imported`;

  return (
    <div ref={resultRef} tabIndex={-1} className="flex flex-col gap-6 outline-none">
      <FormAlert tone={update && added === 0 ? "info" : "success"}>
        <p className="text-foreground font-medium">{headline}</p>
        {alreadyThere > 0 && (
          <p>
            {plural(alreadyThere, "play was", "plays were")} already there and weren&apos;t counted
            twice.
          </p>
        )}
        {update && <p>{endChangeText(endChange)}</p>}
      </FormAlert>

      <dl className="grid gap-4 sm:grid-cols-3">
        <SummaryTile label="New plays" value={count(added)} />
        {update ? (
          <SummaryTile label="Already there" value={count(alreadyThere)} />
        ) : (
          <SummaryTile
            label="Not tracked"
            value={plural(history.unmatchedPlays, "play", "plays")}
          />
        )}
        <SummaryTile label="Data up to" value={dataUpTo} />
      </dl>

      <UnmatchedList history={history} />

      <div>
        {update ? (
          <Button variant="outline" onClick={onUploadAnother}>
            Upload another file
          </Button>
        ) : (
          <Button onClick={onSeeStats}>See my stats</Button>
        )}
      </div>
    </div>
  );
}

/** One sentence on how "data up to" moved after a re-upload (#21). */
function endChangeText(change: ExportEndChange): string {
  const upTo = formatStatsDate(new Date(change.dataUpTo));
  switch (change.kind) {
    case "first":
      return `Your Spotify data now runs up to ${upTo}.`;
    case "newer":
      return `Your Spotify data now runs up to ${upTo} (was ${formatStatsDate(new Date(change.previous))}).`;
    case "not-newer":
      return `This export doesn't go further than the data you already had, so your Spotify data still runs up to ${upTo}.`;
  }
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-border bg-surface-raised flex flex-col gap-1 rounded-sm border p-4">
      <dt className="text-eyebrow text-subtle font-semibold uppercase">{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}

const UNMATCHED_SHOWN = 25;

/** Avenged Sevenfold plays that weren't saved: songs we don't track (live versions, covers…). */
function UnmatchedList({ history }: { history: CollectedHistory }) {
  if (history.unmatched.length === 0) return null;
  const shown = history.unmatched.slice(0, UNMATCHED_SHOWN);
  const rest = history.unmatched.length - shown.length;

  return (
    <details className="group">
      <summary className="text-gold-300 hover:text-gold-200 cursor-pointer text-sm font-medium underline underline-offset-4">
        {plural(history.unmatchedPlays, "play", "plays")} of songs we don&apos;t track{" "}
        {history.unmatchedPlays === 1 ? "was" : "were"} skipped
      </summary>
      <div className="flex flex-col gap-3 pt-4">
        <p className="text-muted text-sm">
          We only count the studio songs on the Songs page, so live versions, demos and songs that
          aren&apos;t on Spotify&apos;s albums are left out.
        </p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {shown.map((track) => (
            <li
              key={`${track.title}|${track.album}`}
              className="border-border flex justify-between gap-4 border-b pb-1.5"
            >
              <span className="min-w-0">
                <span className="text-foreground">{track.title}</span>
                {track.album && <span className="text-subtle"> · {track.album}</span>}
              </span>
              <span className="text-muted shrink-0">{plural(track.plays, "play", "plays")}</span>
            </li>
          ))}
        </ul>
        {rest > 0 && (
          <p className="text-subtle text-xs">And {plural(rest, "more track", "more tracks")}.</p>
        )}
      </div>
    </details>
  );
}
