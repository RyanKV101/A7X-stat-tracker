import type { ReactNode } from "react";

import { AlertIcon } from "@/components/icons";
import { Badge, EmptyState } from "@/components/ui";
import {
  liftSuspension,
  releaseUsername,
  resendVerificationEmail,
  signOutEverywhere,
} from "@/app/dev/user-actions";
import { STAFF_ROLE_LABELS, type StaffRole } from "@/lib/dev/roles";
import { getDevUserDetails, isSuspendedNow } from "@/lib/dev/user-details";
import { formatDevDate } from "@/lib/dev/format";

import { DevActionButton } from "./dev-action";
import { DevDeleteAccount, DevSuspendForm } from "./dev-account-forms";
import { DevSection } from "./dev-section";

/** Placeholder username an unverified sign-up gets when its name is freed (same as #15's trigger). */
function isPlaceholderUsername(username: string, userId: string) {
  return username === `fan_${userId.replace(/-/g, "").slice(0, 12)}`;
}

/**
 * "Account" on the user page (#34, owner + devs): email and login details, suspension state and
 * the account actions. Staff members (and yourself) can't be suspended or deleted here; the
 * buttons are left out and the database refuses it too. Reads cookies; render inside <Suspense>.
 */
export async function DevAccountSection({
  userId,
  username,
  name,
  isSelf,
  targetRole,
}: {
  userId: string;
  username: string;
  name: string;
  isSelf: boolean;
  targetRole: StaffRole | null;
}) {
  const result = await getDevUserDetails(userId);
  const title = "Account";
  if (result.status !== "ok") {
    return (
      <DevSection id="account" title={title}>
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the account details"
          description="Something went wrong, or your role was changed. Try again in a moment."
        />
      </DevSection>
    );
  }

  const d = result.details;
  const suspended = isSuspendedNow(d.bannedUntil);
  const verified = d.emailConfirmedAt !== null;
  const protectedAccount = isSelf || targetRole !== null;

  const rows: { term: string; value: ReactNode }[] = [
    { term: "Email", value: <span className="break-all">{d.email ?? "None"}</span> },
    ...(d.pendingEmail
      ? [
          {
            term: "Changing email to",
            value: <span className="break-all">{d.pendingEmail}</span>,
          },
        ]
      : []),
    {
      term: "Email verified",
      value: verified ? (
        formatDevDate(d.emailConfirmedAt)
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant="crimson">Not verified</Badge>
          {d.confirmationSentAt && (
            <span className="text-subtle text-xs">
              last email {formatDevDate(d.confirmationSentAt)}
            </span>
          )}
        </span>
      ),
    },
    { term: "Signed up", value: formatDevDate(d.createdAt) },
    { term: "Last login", value: formatDevDate(d.lastSignInAt) },
    { term: "Active sessions", value: d.sessions.toLocaleString("en-US") },
    {
      term: "Team role",
      value: d.role ? STAFF_ROLE_LABELS[d.role] : "None",
    },
  ];

  return (
    <DevSection
      id="account"
      title={title}
      description="Login details and account actions. Every action is written to the audit log."
    >
      {suspended && (
        <div
          role="note"
          className="border-crimson-700 bg-crimson-900 text-crimson-300 flex flex-col gap-1 rounded-sm border px-4 py-3 text-sm"
        >
          <p className="font-semibold">
            Suspended{" "}
            {d.suspension?.until
              ? `until ${formatDevDate(d.suspension.until)}`
              : d.suspension
                ? "until lifted"
                : `until ${formatDevDate(d.bannedUntil)}`}
          </p>
          {d.suspension && (
            <p>
              “{d.suspension.reason}”{d.suspension.createdBy && ` · by @${d.suspension.createdBy}`},{" "}
              {formatDevDate(d.suspension.createdAt)}
            </p>
          )}
          <p>They can&apos;t log in, and their profile is hidden from everyone but the team.</p>
        </div>
      )}
      {!suspended && d.suspension && (
        <p className="text-muted text-sm">
          An earlier suspension ended ({formatDevDate(d.suspension.until)}): “{d.suspension.reason}”
        </p>
      )}

      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr]">
        {rows.map((row) => (
          <div key={row.term} className="contents">
            <dt className="text-subtle text-sm">{row.term}</dt>
            <dd className="text-foreground text-sm">{row.value}</dd>
          </div>
        ))}
      </dl>

      <div className="border-border flex flex-col gap-4 border-t pt-5">
        <h3 className="text-foreground text-sm font-semibold">Actions</h3>
        {protectedAccount ? (
          <p className="text-muted text-sm">
            {isSelf
              ? "These actions don't work on your own account. Use your account settings instead."
              : `${name} is on the team. Remove their role first to suspend or delete this account.`}
          </p>
        ) : null}
        <div className="flex flex-col gap-4">
          {!verified && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <DevActionButton action={resendVerificationEmail.bind(null, userId)}>
                Resend verification email
              </DevActionButton>
              {!isPlaceholderUsername(username, userId) && (
                <DevActionButton
                  action={releaseUsername.bind(null, userId)}
                  confirm={{
                    title: `Free the username @${username}?`,
                    description:
                      "This sign-up never verified its email. Its username becomes a placeholder (fan_…), so someone else can take it. If they verify later, they can pick a new one.",
                    confirmLabel: "Free username",
                  }}
                >
                  Free username
                </DevActionButton>
              )}
            </div>
          )}
          {!protectedAccount && (
            <>
              <DevActionButton
                action={signOutEverywhere.bind(null, userId)}
                confirm={{
                  title: `Log ${name} out everywhere?`,
                  description:
                    "Ends every session on every device. A page they already have open can keep working for up to an hour.",
                  confirmLabel: "Log out everywhere",
                }}
              >
                Log out everywhere
              </DevActionButton>
              {suspended ? (
                <DevActionButton
                  action={liftSuspension.bind(null, userId)}
                  confirm={{
                    title: `Lift ${name}'s suspension?`,
                    description: "They can log in again and their profile shows for everyone.",
                    confirmLabel: "Lift suspension",
                  }}
                >
                  Lift suspension
                </DevActionButton>
              ) : (
                <DevSuspendForm userId={userId} name={name} />
              )}
              <DevDeleteAccount userId={userId} username={username} name={name} />
            </>
          )}
        </div>
      </div>
    </DevSection>
  );
}
