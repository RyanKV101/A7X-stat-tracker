import Link from "@/components/link";

import { LockIcon } from "@/components/icons";
import { buttonClasses, Card, CardContent, CardHeader, EmptyState } from "@/components/ui";
import {
  STATS_KIND_LABELS,
  type StatsKind,
  type StatsVisibility,
} from "@/lib/profile/stats-visibility";

const HEADING_IDS: Record<StatsKind, string> = {
  listening: "listening-heading",
  quiz: "quiz-stats-heading",
};

/**
 * Takes the place of someone's quiz or listening stats on their public profile when their privacy
 * setting hides them from the visitor (#32). Says why, and for "followers only" what to do: follow
 * them (the Follow button sits in the profile header) or log in first. Same heading as the real
 * section, so the page outline doesn't change.
 */
export function HiddenStats({
  kind,
  visibility,
  name,
  username,
  loggedIn,
}: {
  kind: StatsKind;
  visibility: StatsVisibility;
  name: string;
  username: string;
  loggedIn: boolean;
}) {
  const title = STATS_KIND_LABELS[kind].title;
  const what = title.toLowerCase();
  const headingId = HEADING_IDS[kind];
  const followersOnly = visibility === "followers";

  return (
    <section aria-labelledby={headingId}>
      <Card>
        <CardHeader>
          <h2 id={headingId} className="text-h3 text-foreground">
            {title}
          </h2>
        </CardHeader>
        <CardContent>
          <EmptyState
            as="h3"
            icon={<LockIcon />}
            title={followersOnly ? "For followers only" : "Private"}
            description={
              followersOnly
                ? loggedIn
                  ? `${name} shares their ${what} with followers only. Follow ${name} to see them.`
                  : `${name} shares their ${what} with followers only. Log in and follow ${name} to see them.`
                : `${name} keeps their ${what} to themselves.`
            }
            action={
              followersOnly && !loggedIn ? (
                <Link
                  href={`/login?next=${encodeURIComponent(`/u/${username}`)}`}
                  className={buttonClasses()}
                >
                  Log in to follow
                </Link>
              ) : undefined
            }
          />
        </CardContent>
      </Card>
    </section>
  );
}
