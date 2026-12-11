"use client";

import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { setFollow } from "@/app/u/actions";
import { UserCheckIcon, UserPlusIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { requestAchievementCheck } from "@/lib/achievements/achievements";
import { cn } from "@/lib/cn";

/**
 * Follow / unfollow toggle (#29). Flips at once (optimistic) and goes back with a message when
 * the server says no. The visible text is "Follow" or "Following"; the username is added for
 * screen readers, and the outcome is announced in a live region. A session that ran out sends
 * the visitor to the login page and back here.
 */
export function FollowButton({
  profileId,
  username,
  following: initialFollowing,
  size = "md",
  className,
}: {
  profileId: string;
  username: string;
  following: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [following, setFollowing] = useState(initialFollowing);
  const [optimistic, setOptimistic] = useOptimistic(following);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "status"; text: string } | null>(null);

  function toggle() {
    if (pending) return;
    const next = !optimistic;
    setMessage(null);
    startTransition(async () => {
      setOptimistic(next);
      const result = await setFollow(profileId, next);
      if (result.status === "ok") {
        setFollowing(result.following);
        // Following a team member who follows you back is an achievement (#48).
        if (result.following) requestAchievementCheck({ scope: "social" });
        setMessage({
          tone: "status",
          text: result.following ? `You now follow @${username}.` : `You unfollowed @${username}.`,
        });
      } else if (result.status === "logged-out") {
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
      } else {
        setMessage({ tone: "error", text: result.message });
      }
    });
  }

  return (
    <div className={cn("flex flex-col items-start gap-1.5", className)}>
      <Button
        variant={optimistic ? "outline" : "primary"}
        size={size}
        onClick={toggle}
        aria-busy={pending || undefined}
        data-following={optimistic}
      >
        {optimistic ? <UserCheckIcon className="size-4" /> : <UserPlusIcon className="size-4" />}
        {optimistic ? "Following" : "Follow"}
        <span className="sr-only"> @{username}</span>
      </Button>
      {/* Both regions stay in the DOM, so screen readers pick up the change. */}
      <p role="status" className="sr-only">
        {message?.tone === "status" ? message.text : ""}
      </p>
      <p role="alert" className="text-crimson-300 text-xs empty:hidden">
        {message?.tone === "error" ? message.text : ""}
      </p>
    </div>
  );
}
