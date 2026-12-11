import Link from "@/components/link";
import type { ReactNode } from "react";

import { AlertIcon, CheckIcon } from "@/components/icons";
import { Badge, type BadgeProps, Card, EmptyState } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import { auditHref } from "@/lib/dev/audit";
import { getDevDashboard, type CronRun, type DevDashboard } from "@/lib/dev/dashboard";
import { formatDevDate } from "@/lib/dev/format";
import { cn } from "@/lib/cn";

/**
 * `/dev/dashboard` (#36, owner + devs; mods get a 404): how the site is doing. Numbers, sign-ups
 * per day, the last ListenBrainz cron run and what needs attention. Read per request. Render
 * inside the panel gate.
 */
export async function DevDashboardPage() {
  await requireDev();
  const data = await getDevDashboard();
  // The database's time of this request: "now" for the stuck-run check.
  const now = data ? Date.parse(data.generatedAt) : 0;

  return (
    <section aria-labelledby="dashboard-heading" className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 id="dashboard-heading" className="text-h3 text-foreground">
          Dashboard
        </h2>
        <p className="text-muted max-w-2xl text-sm">
          How the site is doing right now. Days are Amsterdam days.
          {data && <> Numbers from {formatDevDate(data.generatedAt)}; reload for new ones.</>}
        </p>
      </div>
      {data ? (
        <>
          <Numbers data={data} />
          <SignupsChart days={data.signupsPerDay} />
          <div className="grid gap-6 lg:grid-cols-2">
            <CronCard run={data.lastCronRun} now={now} />
            <ListenBrainzCard data={data} />
          </div>
          <Problems data={data} now={now} />
        </>
      ) : (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the dashboard"
          description="Something went wrong on our side. Try again in a moment."
        />
      )}
    </section>
  );
}

const numberFormat = new Intl.NumberFormat("en-GB");
const n = (value: number) => numberFormat.format(value);
const plural = (value: number, one: string, many: string) =>
  `${n(value)} ${value === 1 ? one : many}`;

function Numbers({ data }: { data: DevDashboard }) {
  const { users, spotify, plays, listenBrainz } = data;
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile
        label="Users"
        value={n(users.total)}
        detail={`${n(users.verified)} verified · ${n(users.suspended)} suspended`}
      />
      <Tile
        label="New this week"
        value={n(users.last7Days)}
        detail="Sign-ups in the last 7 days, verified or not"
      />
      <Tile
        label="Spotify uploads"
        value={n(spotify.uploads)}
        detail={`By ${plural(spotify.users, "fan", "fans")} · ${n(spotify.last7Days)} this week`}
      />
      <Tile
        label="Plays stored"
        value={n(plays.total)}
        detail={`${n(plays.spotifyFile)} Spotify file · ${n(plays.listenBrainz)} ListenBrainz${
          plays.other > 0 ? ` · ${n(plays.other)} other` : ""
        }`}
      />
      <Tile
        label="ListenBrainz connections"
        value={n(listenBrainz.connections)}
        detail={
          listenBrainz.tokenInvalid + listenBrainz.failed > 0
            ? `${n(listenBrainz.tokenInvalid + listenBrainz.failed)} with an error`
            : "None with an error"
        }
      />
      <Tile
        label="Last Spotify upload"
        value={spotify.lastUploadAt ? shortDate(spotify.lastUploadAt) : "None yet"}
        detail={spotify.lastUploadAt ? formatDevDate(spotify.lastUploadAt) : "No uploads so far"}
      />
    </dl>
  );
}

function Tile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="flex flex-col gap-1 p-5">
      <dt className="text-subtle text-xs font-semibold tracking-wider uppercase">{label}</dt>
      <dd className="font-display text-foreground text-2xl">{value}</dd>
      <dd className="text-muted text-xs">{detail}</dd>
    </Card>
  );
}

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Amsterdam",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

/** "9 Dec" for a calendar day ("2026-12-09"). */
function dayLabel(day: string, month: "short" | "long" = "short"): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month,
    ...(month === "long" ? { weekday: "short" as const } : {}),
  }).format(new Date(`${day}T00:00:00Z`));
}

/** Keeps a bar's tooltip inside the card: left-aligned at the start, right-aligned at the end. */
function tooltipAlign(index: number, count: number): string {
  if (index < count / 4) return "left-0";
  if (index >= (count * 3) / 4) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

/**
 * Sign-ups per day, last 30 days: one series of gold bars on a recessive baseline, a tooltip per
 * day on hover, and the same numbers as a table for screen readers.
 */
function SignupsChart({ days }: { days: DevDashboard["signupsPerDay"] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const ticks = [0, Math.floor((days.length - 1) / 2), days.length - 1];

  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-h3 text-foreground">Sign-ups per day</h3>
        <p className="text-muted text-sm">
          {plural(total, "sign-up", "sign-ups")} in the last 30 days (accounts that still exist).
        </p>
      </div>
      {days.length > 0 && (
        <div aria-hidden className="flex flex-col gap-2">
          <div className="relative h-40">
            <span className="text-subtle absolute -top-1 left-0 text-xs">{n(max)}</span>
            <div className="border-border absolute inset-x-0 top-1/2 border-t border-dashed opacity-50" />
            <div className="border-border-strong absolute inset-x-0 bottom-0 flex h-full items-end gap-0.5 border-b pl-8">
              {days.map((d, i) => (
                <div key={d.day} className="group relative flex h-full flex-1 items-end">
                  <div
                    className="bg-gold-500 group-hover:bg-gold-400 w-full rounded-t-[4px]"
                    style={{ height: d.count > 0 ? `max(${(d.count / max) * 100}%, 3px)` : 0 }}
                  />
                  <div
                    className={cn(
                      "border-border-strong bg-ink-900 text-foreground shadow-raised pointer-events-none absolute bottom-full z-10 mb-2 hidden rounded-xs border px-2 py-1 text-xs whitespace-nowrap group-hover:block",
                      tooltipAlign(i, days.length),
                    )}
                  >
                    <span className="text-muted">{dayLabel(d.day, "long")}</span>{" "}
                    <span className="font-semibold">{plural(d.count, "sign-up", "sign-ups")}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="text-subtle flex justify-between pl-8 text-xs">
            {ticks.map((i) => (
              <span key={i}>{days[i] ? dayLabel(days[i].day) : ""}</span>
            ))}
          </div>
        </div>
      )}
      {/* sr-only goes on a wrapper: on the table itself the caption isn't clipped and showed up
          over the card's title. */}
      <div className="sr-only">
        <table>
          <caption>Sign-ups per day, last 30 days</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Sign-ups</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <th scope="row">{dayLabel(d.day, "long")}</th>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** A run still "running" after this long hit the function's time limit or crashed. */
const STUCK_MS = 15 * 60 * 1000;

function cronState(run: CronRun, now: number): { label: string; variant: BadgeProps["variant"] } {
  switch (run.status) {
    case "ok":
      return { label: "OK", variant: "success" };
    case "partial":
      return { label: "With problems", variant: "gold" };
    case "error":
      return { label: "Failed", variant: "crimson" };
    default:
      return now - Date.parse(run.startedAt) > STUCK_MS
        ? { label: "Didn't finish", variant: "crimson" }
        : { label: "Running", variant: "outline" };
  }
}

function cronSummary(run: CronRun): string | null {
  const s = run.summary;
  if (!("users" in s)) return null;
  const parts = [
    `${plural(s.users ?? 0, "user", "users")}: ${n(s.done ?? 0)} done`,
    s.waiting ? `${n(s.waiting)} waiting on an export` : null,
    s.failed ? `${n(s.failed)} failed` : null,
    s.unfinished ? `${n(s.unfinished)} not reached` : null,
  ].filter(Boolean);
  return `${parts.join(", ")}. ${plural(s.added ?? 0, "play", "plays")} added.`;
}

function duration(run: CronRun): string | null {
  if (!run.finishedAt) return null;
  const seconds = Math.max(
    0,
    Math.round((Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000),
  );
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

function CronCard({ run, now }: { run: CronRun | null; now: number }) {
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-h3 text-foreground">Last ListenBrainz sync</h3>
        {run && <Badge variant={cronState(run, now).variant}>{cronState(run, now).label}</Badge>}
      </div>
      {run ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-subtle">Started</dt>
          <dd className="text-foreground">{formatDevDate(run.startedAt)}</dd>
          {duration(run) && (
            <>
              <dt className="text-subtle">Took</dt>
              <dd className="text-foreground">{duration(run)}</dd>
            </>
          )}
          {cronSummary(run) && (
            <>
              <dt className="text-subtle">Result</dt>
              <dd className="text-foreground">{cronSummary(run)}</dd>
            </>
          )}
          {run.error && (
            <>
              <dt className="text-subtle">Error</dt>
              <dd className="text-crimson-300 break-words">{run.error}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="text-muted text-sm">
          No run recorded yet. The daily sync runs at 04:17 UTC; runs are recorded from this version
          on.
        </p>
      )}
    </Card>
  );
}

function ListenBrainzCard({ data }: { data: DevDashboard }) {
  const lb = data.listenBrainz;
  return (
    <Card className="flex flex-col gap-4 p-6">
      <h3 className="text-h3 text-foreground">ListenBrainz connections</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
        <dt className="text-subtle">Connected</dt>
        <dd className="text-foreground text-right">{n(lb.connections)}</dd>
        <dt className="text-subtle">Token no longer works</dt>
        <dd className="text-foreground text-right">{n(lb.tokenInvalid)}</dd>
        <dt className="text-subtle">Last sync failed</dt>
        <dd className="text-foreground text-right">{n(lb.failed)}</dd>
        <dt className="text-subtle">Waiting on a ListenBrainz export</dt>
        <dd className="text-foreground text-right">{n(lb.waitingOnExport)}</dd>
        <dt className="text-subtle">Never synced yet</dt>
        <dd className="text-foreground text-right">{n(lb.neverSynced)}</dd>
      </dl>
    </Card>
  );
}

function Problems({ data, now }: { data: DevDashboard; now: number }) {
  const { cronRuns, listenBrainz, failedDeletes } = data.problems;
  const items: { key: string; when: string; content: ReactNode }[] = [
    ...cronRuns.map((run) => ({
      key: `cron-${run.id}`,
      when: run.startedAt,
      content: (
        <>
          <span className="text-foreground font-semibold">
            ListenBrainz sync: {cronState(run, now).label.toLowerCase()}
          </span>
          <span className="text-muted">
            {run.error ?? cronSummary(run) ?? "It never recorded an end."}
          </span>
        </>
      ),
    })),
    ...listenBrainz.map((row) => ({
      key: `lb-${row.userId}`,
      when: row.lastSyncedAt ?? "",
      content: (
        <>
          <span className="text-foreground font-semibold">
            <Link
              href={`/dev/profiles/${row.userId}#listening`}
              className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
            >
              @{row.username}
            </Link>{" "}
            (ListenBrainz {row.listenBrainzUser}):{" "}
            {row.error === "token_invalid" ? "token no longer works" : "last sync failed"}
          </span>
          <span className="text-muted">Last synced: {formatDevDate(row.lastSyncedAt)}</span>
        </>
      ),
    })),
    ...failedDeletes.map((row) => ({
      key: `delete-${row.id}`,
      when: row.createdAt,
      content: (
        <>
          <span className="text-foreground font-semibold">
            Account delete failed
            {row.targetUsername && (
              <>
                {" "}
                for{" "}
                <Link
                  href={auditHref({ user: row.targetUsername })}
                  className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
                >
                  @{row.targetUsername}
                </Link>
              </>
            )}
          </span>
          <span className="text-muted">{formatDevDate(row.createdAt)}</span>
        </>
      ),
    })),
  ];

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-h3 text-foreground">Recent problems</h3>
        <p className="text-muted text-sm">
          Failed or unfinished cron runs (last 14 days), ListenBrainz connections with an error, and
          failed account deletes (last 30 days).
        </p>
      </div>
      {items.length === 0 ? (
        <p className="text-muted flex items-center gap-2 text-sm">
          <CheckIcon className="size-4 shrink-0 text-emerald-400" aria-hidden />
          Nothing needs attention.
        </p>
      ) : (
        <ul className="divide-border flex flex-col divide-y">
          {items.map((item) => (
            <li key={item.key} className="flex flex-col gap-0.5 py-3 text-sm first:pt-0 last:pb-0">
              {item.content}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
