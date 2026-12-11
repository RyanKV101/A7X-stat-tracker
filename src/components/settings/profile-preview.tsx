import Link from "@/components/link";
import { redirect } from "next/navigation";

import { AlertIcon } from "@/components/icons";
import { PublicProfilePreview } from "@/components/social/public-profile";
import { buttonClasses, EmptyState } from "@/components/ui";
import { cn } from "@/lib/cn";
import { getMyProfile } from "@/lib/profile/profile";
import {
  PREVIEW_AUDIENCE_LABELS,
  PREVIEW_AUDIENCES,
  PROFILE_PREVIEW_HREF,
  previewHref,
  settingsHref,
  type PreviewAudience,
} from "@/lib/settings";

const linkClasses =
  "text-gold-300 hover:text-gold-200 font-semibold underline-offset-4 hover:underline focus-visible:underline";

/**
 * Profile settings > Public profile preview (#37): your `/u/<username>` page the way another fan
 * sees it, with a switch between a fan who doesn't follow you and a follower (`?as=followers`), so
 * "followers only" settings can be checked. Reads cookies, so render it inside <Suspense>.
 */
export async function ProfilePreview({ audience }: { audience: Promise<PreviewAudience> }) {
  const [result, as] = await Promise.all([getMyProfile(), audience]);
  if (result.status === "logged-out") redirect(`/login?next=${PROFILE_PREVIEW_HREF}`);
  if (result.status === "error") {
    return (
      <EmptyState
        icon={<AlertIcon />}
        title="Couldn't load your profile"
        description="Something went wrong on our side. Please try again in a moment."
      />
    );
  }
  const { profile } = result;
  const url = `/u/${profile.username}`;

  return (
    <>
      <div className="border-border bg-surface flex flex-col gap-4 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted text-sm">
          This is{" "}
          <Link href={url} className={linkClasses}>
            {profile.username}
          </Link>{" "}
          the way {as === "followers" ? "your followers" : "fans who don't follow you"} see it. Who
          can see your stats is set in{" "}
          <Link href={settingsHref("privacy")} className={linkClasses}>
            Privacy
          </Link>
          .
        </p>
        <nav aria-label="Preview as" className="shrink-0">
          <ul className="flex flex-wrap gap-2">
            {PREVIEW_AUDIENCES.map((option) => {
              const active = option === as;
              return (
                <li key={option}>
                  <Link
                    href={previewHref(option)}
                    replace
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={buttonClasses({
                      variant: active ? "outline" : "ghost",
                      size: "sm",
                      className: cn(active && "bg-gold-900"),
                    })}
                  >
                    {PREVIEW_AUDIENCE_LABELS[option]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      <PublicProfilePreview profile={profile} audience={as} />
    </>
  );
}
