import Link from "@/components/link";

import { releaseUsername, resendVerificationEmail } from "@/app/dev/user-actions";
import { AlertIcon, MailIcon } from "@/components/icons";
import { Badge, buttonClasses, Card, EmptyState } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import { formatDevDate } from "@/lib/dev/format";
import { listUnverifiedSignUps } from "@/lib/dev/unverified";

import { DevActionButton } from "./dev-action";
import { devProfileHref } from "./dev-profile-search";

/**
 * Unverified sign-ups (#34, owner + devs; mods get a 404): every account that never confirmed its
 * email, oldest first, with its email, sign-up date and whether the username was freed already.
 * "Free username" turns it into the fan_<12 hex> placeholder, so someone else can take it (the
 * known gap from #15). Render inside the panel gate (reads cookies).
 */
export async function DevUnverifiedList({ page }: { page: number }) {
  await requireDev();
  const result = await listUnverifiedSignUps(page);

  const heading = (
    <div className="flex flex-col gap-1">
      <h2 className="text-h3 text-foreground flex items-center gap-2">
        <MailIcon className="text-gold-400 size-5" />
        Unverified sign-ups
      </h2>
      <p className="text-muted max-w-2xl text-sm">
        Accounts that never confirmed their email. They can&apos;t log in, but they keep their
        username until it&apos;s freed. They&apos;re hidden from the fan search.
      </p>
    </div>
  );

  if (!result) {
    return (
      <section className="flex flex-col gap-6">
        {heading}
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the sign-ups"
          description="Something went wrong, or your role was changed. Try again in a moment."
        />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      {heading}
      <p role="status" className="text-muted text-sm">
        {result.total === 0
          ? "No unverified sign-ups."
          : `${result.total.toLocaleString("en-US")} unverified ${result.total === 1 ? "sign-up" : "sign-ups"}, oldest first.`}
      </p>
      {result.entries.length > 0 && (
        <Card>
          <ul aria-label="Unverified sign-ups" className="divide-border divide-y">
            {result.entries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <Link
                    href={devProfileHref(entry.id)}
                    className="text-foreground hover:text-gold-300 font-semibold break-all transition-colors"
                  >
                    @{entry.username}
                  </Link>
                  <span className="text-muted text-sm break-all">{entry.email ?? "No email"}</span>
                  <span className="text-subtle text-xs">
                    Signed up {formatDevDate(entry.createdAt)}
                    {entry.confirmationSentAt &&
                      ` · last email ${formatDevDate(entry.confirmationSentAt)}`}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                  {entry.released ? (
                    <Badge variant="outline">Username freed</Badge>
                  ) : (
                    <DevActionButton
                      action={releaseUsername.bind(null, entry.id)}
                      confirm={{
                        title: `Free the username @${entry.username}?`,
                        description:
                          "Its username becomes a placeholder (fan_…), so someone else can take it. If they verify later, they can pick a new one.",
                        confirmLabel: "Free username",
                      }}
                    >
                      Free username
                    </DevActionButton>
                  )}
                  <DevActionButton
                    action={resendVerificationEmail.bind(null, entry.id)}
                    variant="ghost"
                  >
                    Resend email
                  </DevActionButton>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {result.pageCount > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Link
              href={`/dev/unverified?page=${page - 1}`}
              className={buttonClasses({ variant: "ghost", size: "sm" })}
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted text-sm">
            Page {page} of {result.pageCount}
          </span>
          {page < result.pageCount ? (
            <Link
              href={`/dev/unverified?page=${page + 1}`}
              className={buttonClasses({ variant: "ghost", size: "sm" })}
            >
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
      {result.entries.length === 0 && page > 1 && (
        <Link
          href="/dev/unverified"
          className={buttonClasses({ variant: "outline", size: "sm", className: "self-start" })}
        >
          Back to the first page
        </Link>
      )}
    </section>
  );
}
