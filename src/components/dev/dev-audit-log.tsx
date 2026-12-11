import Form from "next/form";
import Link from "@/components/link";

import { AlertIcon } from "@/components/icons";
import { Button, buttonClasses, Card, EmptyState, Input, Select } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import {
  auditActionLabel,
  auditActionOptions,
  auditDetailLines,
  auditHref,
  type AuditQuery,
} from "@/lib/dev/audit";
import {
  getAuditFilterChoices,
  getAuditPage,
  type AuditEntry,
  type AuditFilterChoices,
} from "@/lib/dev/dashboard";
import { formatDevDate } from "@/lib/dev/format";

import { devProfileHref } from "./dev-profile-search";

/**
 * `/dev/audit` (#36, owner + devs; mods get a 404): every dev action, newest first, 50 per page.
 * Filters by who did it, the action (or a group of actions) and the user it was done to, all in
 * the URL (plain GET form). Render inside the panel gate.
 */
export async function DevAuditLog({ query }: { query: AuditQuery }) {
  await requireDev();
  const filters = { actor: query.actor, action: query.action, user: query.user };
  const [page, choices] = await Promise.all([
    getAuditPage(filters, query.before),
    getAuditFilterChoices(),
  ]);
  const filtered = Boolean(filters.actor || filters.action || filters.user);

  return (
    <section aria-labelledby="audit-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="audit-heading" className="text-h3 text-foreground">
          Audit log
        </h2>
        <p className="text-muted max-w-2xl text-sm">
          Every change made in this panel: who did it, to which user or item, and when. Entries
          can&apos;t be edited or removed.
        </p>
      </div>

      <AuditFilterForm query={query} choices={choices} filtered={filtered} />

      {!page ? (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the audit log"
          description="Something went wrong on our side. Try again in a moment."
        />
      ) : page.entries.length === 0 ? (
        <EmptyState
          icon={<AlertIcon />}
          title={filtered ? "No entries match these filters" : "Nothing logged yet"}
          description={
            filtered ? "Try fewer filters." : "Changes made in the panel will show up here."
          }
        />
      ) : (
        <>
          <ol aria-label="Audit log entries" className="flex flex-col gap-3">
            {page.entries.map((entry) => (
              <li key={entry.id}>
                <AuditRow entry={entry} />
              </li>
            ))}
          </ol>
          <nav aria-label="Audit log pages" className="flex flex-wrap gap-3">
            {query.before && (
              <Link
                href={auditHref(filters)}
                className={buttonClasses({ variant: "ghost", size: "sm" })}
              >
                Back to the newest
              </Link>
            )}
            {page.nextBefore && (
              <Link
                href={auditHref({ ...filters, before: page.nextBefore })}
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                Older entries
              </Link>
            )}
          </nav>
        </>
      )}
    </section>
  );
}

function AuditFilterForm({
  query,
  choices,
  filtered,
}: {
  query: AuditQuery;
  choices: AuditFilterChoices | null;
  filtered: boolean;
}) {
  const actors = choices?.actors ?? [];
  const actions = choices?.actions ?? [];
  // Keep a filter from the URL selectable even when it no longer occurs in the log.
  const actionOptions = auditActionOptions(
    query.action && !query.action.endsWith(".") && !actions.includes(query.action)
      ? [...actions, query.action]
      : actions,
  );
  if (query.action && !actionOptions.some((o) => o.value === query.action)) {
    actionOptions.push({ value: query.action, label: query.action });
  }

  return (
    <Card className="p-5">
      <Form
        key={auditHref(query)}
        action="/dev/audit"
        aria-label="Filter the audit log"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1fr_auto] lg:items-end"
      >
        <Select
          id="audit-actor"
          name="actor"
          label="Done by"
          defaultValue={query.actor ?? ""}
          options={[
            { value: "", label: "Anyone" },
            ...actors.map((a) => ({ value: a.id, label: a.username ? `@${a.username}` : a.id })),
          ]}
        />
        <Select
          id="audit-action"
          name="action"
          label="Action"
          defaultValue={query.action ?? ""}
          options={[{ value: "", label: "All actions" }, ...actionOptions]}
        />
        <Input
          id="audit-user"
          name="user"
          label="Done to (username)"
          defaultValue={query.user ?? ""}
          placeholder="e.g. DevBat"
          maxLength={21}
          autoComplete="off"
          spellCheck={false}
        />
        <div className="flex gap-2">
          <Button type="submit">Filter</Button>
          {filtered && (
            <Link href="/dev/audit" className={buttonClasses({ variant: "ghost" })}>
              Clear
            </Link>
          )}
        </div>
      </Form>
    </Card>
  );
}

const linkClass = "text-gold-300 hover:text-gold-200 underline underline-offset-4";

function AuditRow({ entry }: { entry: AuditEntry }) {
  const lines = auditDetailLines(entry.details);
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-foreground text-sm">
          <span className="font-semibold">{auditActionLabel(entry.action)}</span>{" "}
          <code className="text-subtle text-xs">{entry.action}</code>
        </p>
        <p className="text-subtle text-xs">
          <time dateTime={entry.createdAt}>{formatDevDate(entry.createdAt)}</time>
        </p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-subtle">By</dt>
        <dd className="text-foreground">
          {entry.actorId ? (
            <Link href={auditHref({ actor: entry.actorId })} className={linkClass}>
              @{entry.actorUsername ?? "unknown"}
            </Link>
          ) : (
            <span className="text-muted">A deleted account</span>
          )}
        </dd>
        {(entry.targetUserId || entry.targetUsername) && (
          <>
            <dt className="text-subtle">To</dt>
            <dd className="text-foreground flex flex-wrap gap-x-3">
              {entry.targetUsername ? (
                <Link href={auditHref({ user: entry.targetUsername })} className={linkClass}>
                  @{entry.targetUsername}
                </Link>
              ) : (
                <span className="text-muted">Unknown user</span>
              )}
              {entry.targetUserId ? (
                <Link href={devProfileHref(entry.targetUserId)} className={linkClass}>
                  Open their page
                </Link>
              ) : (
                <span className="text-muted">(account deleted)</span>
              )}
            </dd>
          </>
        )}
        {lines.map((line, index) => (
          <div key={`${line.key}-${index}`} className="contents">
            <dt className="text-subtle">{line.key}</dt>
            <dd className="text-foreground min-w-0 break-words">
              {line.before !== undefined ? (
                <>
                  <span className="sr-only">changed from </span>
                  <span className="text-muted line-through">{line.before}</span>
                  <span className="text-subtle" aria-hidden>
                    {" "}
                    →{" "}
                  </span>
                  <span className="sr-only"> to </span>
                  {line.value}
                </>
              ) : (
                line.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
