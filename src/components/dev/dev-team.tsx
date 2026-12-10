import { UsersIcon } from "@/components/icons";
import { getCurrentUser } from "@/lib/auth/current-user";
import { requireStaff } from "@/lib/dev/access";
import { formatDevDate } from "@/lib/dev/format";
import { listStaff } from "@/lib/dev/team";

import { DevTeamManager, type TeamRow } from "./dev-team-manager";

/**
 * "Team" (#34, reworked in #43): everyone with a role, and for the owner / head mods a search to
 * find anyone plus role cards to give, change or remove a role. Render inside the panel gate.
 */
export async function DevTeam() {
  const [role, viewer, team] = await Promise.all([requireStaff(), getCurrentUser(), listStaff()]);

  const rows: TeamRow[] | null =
    team?.map((member) => ({
      userId: member.userId,
      username: member.username,
      nickname: member.nickname,
      avatarUrl: member.avatarUrl,
      role: member.role,
      since:
        member.role === "owner"
          ? "Site owner"
          : `Since ${formatDevDate(member.grantedAt)}${member.grantedBy ? ` · by @${member.grantedBy}` : ""}`,
    })) ?? null;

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

      <DevTeamManager actor={role} viewerId={viewer?.id ?? null} team={rows} />
    </section>
  );
}
