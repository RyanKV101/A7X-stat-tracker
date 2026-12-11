import Link from "@/components/link";
import type { ReactNode } from "react";

import { ProfileTagList } from "@/components/profile/profile-tags";
import { Avatar } from "@/components/ui";
import type { ProfileTag } from "@/lib/dev/profile-tags";

import { FollowButton } from "./follow-button";

export type FanRowProfile = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
};

/**
 * One fan in a list (followers / following #29, search results #31): picture, name and
 * @username linking to their profile, plus a Follow / Following button for a logged-in viewer
 * ("You" on the viewer's own row). `detail` is extra text after the username, shown from `sm` up.
 */
export function FanRow({
  profile,
  viewerId,
  following,
  detail,
  tags,
}: {
  profile: FanRowProfile;
  viewerId: string | null;
  following: boolean;
  detail?: ReactNode;
  /** Dev-given tags (#33), e.g. from `getTagsForProfiles`; not passed by any list yet. */
  tags?: ProfileTag[];
}) {
  const name = profile.nickname || profile.username;

  return (
    <li className="flex items-center gap-4 px-4 py-3 sm:px-6">
      <Link
        href={`/u/${profile.username}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-sm"
      >
        <Avatar name={name} src={profile.avatarUrl} size="md" />
        <div className="flex min-w-0 flex-col">
          <span className="text-foreground group-hover:text-gold-300 truncate font-semibold transition-colors">
            {name}
          </span>
          <span className="text-muted truncate text-sm">
            @{profile.username}
            {detail && <span className="text-subtle hidden sm:inline"> · {detail}</span>}
          </span>
          {tags && tags.length > 0 && <ProfileTagList tags={tags} size="sm" className="mt-1" />}
        </div>
      </Link>
      {viewerId && viewerId !== profile.id && (
        <FollowButton
          profileId={profile.id}
          username={profile.username}
          following={following}
          size="sm"
          className="shrink-0 items-end"
        />
      )}
      {viewerId === profile.id && <span className="text-subtle shrink-0 text-xs">You</span>}
    </li>
  );
}
