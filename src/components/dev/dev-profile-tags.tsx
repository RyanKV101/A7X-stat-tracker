import Link from "next/link";
import { notFound } from "next/navigation";

import { AlertIcon, ArrowLeftIcon, ProfileIcon } from "@/components/icons";
import { Avatar, Badge, buttonClasses, Card, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getProfileById } from "@/lib/profile/profile";
import { getProfileTags } from "@/lib/profile/tags";

import { ProfileTagsEditor } from "./profile-tags-editor";

/**
 * `/dev/profiles/<id>` (#33): who this is, plus the tag editor. Unknown ids are a 404.
 * Render inside the dev gate (reads cookies).
 */
export async function DevProfileTags({ profileId }: { profileId: string }) {
  const [result, viewer] = await Promise.all([getProfileById(profileId), getCurrentUser()]);
  if (result.status === "not-found") notFound();

  const back = (
    <Link
      href="/dev"
      className={buttonClasses({ variant: "ghost", size: "sm", className: "self-start" })}
    >
      <ArrowLeftIcon className="size-4" />
      Back to profile search
    </Link>
  );

  if (result.status === "error") {
    return (
      <>
        {back}
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load this profile"
          description="Something went wrong on our side. Please try again in a moment."
        />
      </>
    );
  }

  const { profile } = result;
  const tags = await getProfileTags(profile.id);
  const name = profile.nickname || profile.username;

  return (
    <>
      {back}
      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
        <Avatar name={name} src={profile.avatarUrl} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-h3 text-foreground flex flex-wrap items-center gap-2 break-words">
            {name}
            {viewer?.id === profile.id && <Badge variant="outline">You</Badge>}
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
      <ProfileTagsEditor profileId={profile.id} profileName={name} initialTags={tags} />
    </>
  );
}
