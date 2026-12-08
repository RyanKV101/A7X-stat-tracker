import Link from "next/link";

import { revokeRole } from "@/app/dev/team-actions";
import { AlertIcon, UsersIcon } from "@/components/icons";
import { Avatar, Badge, Card, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { requireStaff } from "@/lib/dev/access";
import { formatDevDate } from "@/lib/dev/format";
import {
  canManageTeam,
  canRevokeRole,
  grantableRoles,
  STAFF_ROLE_DESCRIPTIONS,
  STAFF_ROLE_LABELS,
  STAFF_ROLES,
} from "@/lib/dev/roles";
import { listStaff } from "@/lib/dev/team";

import { DevActionButton } from "./dev-action";
import { devProfileHref } from "./dev-profile-search";
import { DevGrantRoleForm } from "./dev-grant-role-form";

/**
 * "Team" (#34): everyone with a role, what each role may do, and for the owner / head mods a form
 * to give a role plus a remove button per member they may change. Render inside the panel gate.
 */
export async function DevTeam() {
  const [role, viewer, team] = await Promise.all([requireStaff(), getCurrentUser(), listStaff()]);
  const manages = canManageTeam(role);

  return (
    <section aria-labelledby="dev-team-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="dev-team-heading" className="text-h3 text-foreground flex items-center gap-2">
          <UsersIcon className="text-gold-400 size-5" />
          Team
        </h2>
        <p className="text-muted max-w-2xl text-sm">
          {role === "owner"
            ? "You give and take away the dev, head mod and mod roles."
            : role === "head_mod"
              ? "As head mod you can add and remove mods."
              : "Only the owner and head mods can change the team."}{" "}
          Every change is written to the audit log.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        {STAFF_ROLES.map((item) => (
          <div key={item} className="border-border rounded-sm border px-4 py-3">
            <dt className="text-foreground text-sm font-semibold">{STAFF_ROLE_LABELS[item]}</dt>
            <dd className="text-muted text-sm">{STAFF_ROLE_DESCRIPTIONS[item]}</dd>
          </div>
        ))}
      </dl>

      {manages && <DevGrantRoleForm roles={grantableRoles(role)} />}

      {!team ? (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the team"
          description="Something went wrong, or your role was changed. Try again in a moment."
        />
      ) : (
        <Card>
          <ul aria-label="Team members" className="divide-border divide-y">
            {team.map((member) => {
              const name = member.nickname || member.username;
              const isSelf = member.userId === viewer?.id;
              return (
                <li
                  key={member.userId}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={name} src={member.avatarUrl} size="md" />
                    <div className="flex min-w-0 flex-col">
                      <Link
                        href={devProfileHref(member.userId)}
                        className="text-foreground hover:text-gold-300 truncate font-semibold transition-colors"
                      >
                        {name}
                      </Link>
                      <span className="text-muted truncate text-sm">@{member.username}</span>
                      <span className="text-subtle text-xs">
                        {member.role === "owner"
                          ? "Site owner"
                          : `Since ${formatDevDate(member.grantedAt)}${member.grantedBy ? ` · by @${member.grantedBy}` : ""}`}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                    {isSelf && <Badge variant="outline">You</Badge>}
                    <Badge
                      variant={
                        member.role === "owner" || member.role === "dev" ? "gold" : "default"
                      }
                    >
                      {STAFF_ROLE_LABELS[member.role]}
                    </Badge>
                    {canRevokeRole(role, member.role, isSelf) && (
                      <DevActionButton
                        action={revokeRole.bind(null, member.userId)}
                        variant="ghost"
                        confirm={{
                          title: `Remove ${name} from the team?`,
                          description: `They lose the ${STAFF_ROLE_LABELS[member.role].toLowerCase()} role and the ${member.role === "dev" ? "Dev" : "Mod"} panel right away.`,
                          confirmLabel: "Remove role",
                          danger: true,
                        }}
                      >
                        Remove role
                      </DevActionButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}
