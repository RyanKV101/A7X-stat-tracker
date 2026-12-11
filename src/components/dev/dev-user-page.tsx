import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AlertIcon, ArrowLeftIcon, ProfileIcon } from "@/components/icons";
import { Avatar, Badge, buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getStaffRole } from "@/lib/dev/access";
import { canModerate, hasDevPowers, STAFF_ROLE_LABELS, type StaffRole } from "@/lib/dev/roles";
import { listStaff } from "@/lib/dev/team";
import { getProfileById } from "@/lib/profile/profile";
import { getTagsForProfiles } from "@/lib/profile/tags";
import { getTitleOverride } from "@/lib/profile/title-override";
import { loadListenerTiers } from "@/lib/stats/listener-tiers";

import { DevAccountSection } from "./dev-account-section";
import { DevAchievementsSection } from "./dev-achievements-section";
import { DevListeningSection } from "./dev-listening-section";
import { DevModerationForm } from "./dev-moderation-form";
import { DevSection } from "./dev-section";
import { DevSpecialTitleForm } from "./dev-special-title-form";
import { ProfileTagsEditor } from "./profile-tags-editor";

/**
 * `/dev/profiles/<id>` (#33 tags, #34 the whole user page). Sections by role:
 * - every staff role: profile moderation, special listener title, tags, achievements (#48, read-only);
 * - owner + devs: account details and actions, listening data.
 * Mods can't moderate team members (only devs can; nobody but the owner the owner), so those
 * sections show a note instead. Unknown ids are a 404. Render inside the panel gate.
 */
export async function DevUserPage({ userId }: { userId: string }) {
  const [result, viewer, role, team, tiers] = await Promise.all([
    getProfileById(userId),
    getCurrentUser(),
    getStaffRole(),
    listStaff(),
    loadListenerTiers(),
  ]);
  if (result.status === "not-found") notFound();

  const back = (
    <Link
      href="/dev"
      className={buttonClasses({ variant: "ghost", size: "sm", className: "self-start" })}
    >
      <ArrowLeftIcon className="size-4" />
      Back to user search
    </Link>
  );

  if (result.status === "error" || !role) {
    return (
      <>
        {back}
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load this user"
          description="Something went wrong on our side. Please try again in a moment."
        />
      </>
    );
  }

  const { profile } = result;
  const name = profile.nickname || profile.username;
  const isSelf = viewer?.id === profile.id;
  const targetRole: StaffRole | null = team?.find((m) => m.userId === profile.id)?.role ?? null;
  const devPowers = hasDevPowers(role);
  const mayModerate = canModerate(role, targetRole, isSelf);
  const [tags, special] = await Promise.all([
    getTagsForProfiles([profile.id]).then((map) => map.get(profile.id) ?? []),
    getTitleOverride(profile.id),
  ]);

  const sections: { id: string; label: string }[] = [
    ...(devPowers ? [{ id: "account", label: "Account" }] : []),
    { id: "moderation", label: "Profile" },
    { id: "special-title", label: "Special title" },
    { id: "tags", label: "Tags" },
    { id: "achievements", label: "Achievements" },
    ...(devPowers ? [{ id: "listening", label: "Listening data" }] : []),
  ];

  const staffNote = (
    <p className="text-muted text-sm">
      {name} is {targetRole === "owner" ? "the owner" : "on the team"}. Only{" "}
      {targetRole === "owner" ? "the owner" : "devs and the owner"} can change this.
    </p>
  );

  return (
    <>
      {back}
      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
        <Avatar name={name} src={profile.avatarUrl} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-h3 text-foreground flex flex-wrap items-center gap-2 break-words">
            {name}
            {isSelf && <Badge variant="outline">You</Badge>}
            {targetRole && <Badge variant="gold">{STAFF_ROLE_LABELS[targetRole]}</Badge>}
          </h2>
          <p className="text-muted text-sm break-all">@{profile.username}</p>
        </div>
        <Link
          href={`/u/${profile.username}`}
          className={buttonClasses({ variant: "outline", size: "sm" })}
        >
          <ProfileIcon className="size-4" />
          View public profile
        </Link>
      </Card>

      <nav aria-label="Sections of this page">
        <ul className="flex flex-wrap gap-2">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className={buttonClasses({ variant: "ghost", size: "sm" })}
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {devPowers && (
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <DevAccountSection
            userId={profile.id}
            username={profile.username}
            name={name}
            isSelf={isSelf}
            targetRole={targetRole}
          />
        </Suspense>
      )}

      <DevSection
        id="moderation"
        title="Profile"
        description="Fix or moderate what this user shows on their profile. Every change is written to the audit log."
      >
        {mayModerate ? (
          <DevModerationForm
            key={`${profile.username}|${profile.nickname}|${profile.bio}`}
            userId={profile.id}
            name={name}
            initial={{
              username: profile.username,
              nickname: profile.nickname ?? "",
              bio: profile.bio ?? "",
            }}
            avatarUrl={profile.avatarUrl}
            bannerUrl={profile.bannerUrl}
          />
        ) : (
          staffNote
        )}
      </DevSection>

      <DevSection
        id="special-title"
        title="Special listener title"
        description="Replaces the lifetime title they earned, on their profile and everywhere it shows. Pick a tier for the emblem and, if you like, your own text."
      >
        {mayModerate ? (
          <DevSpecialTitleForm
            key={special ? `${special.tierId}|${special.label}` : "none"}
            userId={profile.id}
            name={name}
            current={special}
            tiers={tiers}
          />
        ) : (
          staffNote
        )}
      </DevSection>

      <div id="tags" className="scroll-mt-24">
        <ProfileTagsEditor profileId={profile.id} profileName={name} initialTags={tags} />
      </div>

      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <DevAchievementsSection userId={profile.id} name={name} />
      </Suspense>

      {devPowers && (
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <DevListeningSection userId={profile.id} name={name} />
        </Suspense>
      )}
    </>
  );
}
