import Link from "@/components/link";
import type { ReactNode } from "react";

import { AlertIcon, SearchIcon, UsersIcon } from "@/components/icons";
import { buttonClasses, Card, EmptyState } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { cn } from "@/lib/cn";
import { getFollowedIds } from "@/lib/social/follows";
import { searchFans } from "@/lib/social/search";
import { FAN_QUERY_MIN, FAN_SEARCH_LIMIT, fanSearchHref } from "@/lib/social/search-query";

import { FanRow } from "./fan-row";

/**
 * Results of a fan search (#31): picture, name, @username and (logged in) a Follow button per
 * fan. The status line above the results is always rendered in the same place, so screen readers
 * announce every new outcome. Render inside <Suspense> (reads cookies).
 */
export async function FanResults({ query }: { query: string }) {
  const [result, viewer] = await Promise.all([searchFans(query), getCurrentUser()]);

  let summary = "";
  // Hidden summaries are still announced; the visible body says the same thing.
  let summaryVisible = true;
  let body: ReactNode = null;

  switch (result.status) {
    case "empty":
      summaryVisible = false;
      body = (
        <EmptyState
          icon={<UsersIcon />}
          title="Find your fellow fans"
          description="Search by username or nickname to find friends, check out their stats and follow them."
        />
      );
      break;
    case "too-short":
      summary = `Type at least ${FAN_QUERY_MIN} characters to search.`;
      break;
    case "error":
      summary = "Couldn't search right now.";
      summaryVisible = false;
      body = (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't search right now"
          description="Something went wrong on our side. Please try again in a moment."
        />
      );
      break;
    case "ok": {
      if (result.total === 0) {
        summary = "No fans found.";
        summaryVisible = false;
        body = (
          <EmptyState
            icon={<SearchIcon />}
            title="No fans found"
            description={`Nobody matches “${result.query}”. Check the spelling or try part of the name.`}
          />
        );
        break;
      }

      summary =
        result.total > result.entries.length
          ? `Showing the top ${FAN_SEARCH_LIMIT} of ${result.total.toLocaleString("en-US")} fans. Keep typing to narrow it down.`
          : `${result.total} ${result.total === 1 ? "fan" : "fans"} found`;

      const followed = viewer
        ? await getFollowedIds(
            viewer.id,
            result.entries.map((entry) => entry.id),
          )
        : new Set<string>();

      body = (
        <>
          <Card>
            <ul aria-label="Search results" className="divide-border divide-y">
              {result.entries.map((entry) => (
                <FanRow
                  key={entry.id}
                  profile={entry}
                  viewerId={viewer?.id ?? null}
                  following={followed.has(entry.id)}
                />
              ))}
            </ul>
          </Card>
          {!viewer && (
            <p className="text-muted text-sm">
              Want to follow someone?{" "}
              <Link
                href={`/login?next=${encodeURIComponent(fanSearchHref(result.query))}`}
                className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
              >
                Log in
              </Link>{" "}
              or{" "}
              <Link
                href="/signup"
                className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
              >
                create an account
              </Link>
              .
            </p>
          )}
        </>
      );
      break;
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className={cn("text-muted text-sm", !summaryVisible && "sr-only")}>
        {summary}
      </p>
      {body}
    </div>
  );
}

/** Link to the fan search, e.g. from an empty "following" list. */
export function FindFansLink() {
  return (
    <Link href="/fans" className={buttonClasses({ variant: "outline" })}>
      <SearchIcon className="size-4" />
      Find fans
    </Link>
  );
}
