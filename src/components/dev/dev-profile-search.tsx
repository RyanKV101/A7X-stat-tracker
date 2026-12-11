import Form from "next/form";
import Link from "@/components/link";
import { Suspense, type ReactNode } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { AlertIcon, ProfileIcon, SearchIcon } from "@/components/icons";
import {
  Avatar,
  Badge,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  Input,
  Skeleton,
} from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { cn } from "@/lib/cn";
import { devProfileHref } from "@/lib/dev/paths";
import { STAFF_ROLE_LABELS } from "@/lib/dev/roles";
import { DEV_SEARCH_LIMIT, devSearchProfiles } from "@/lib/dev/search";
import { FAN_QUERY_MAX, FAN_QUERY_MIN } from "@/lib/social/search-query";

// Moved to `@/lib/dev/paths` in #43 so client components can use it; re-exported for old imports.
export { devProfileHref };

/**
 * "Find a user" on `/dev` (#33, #34): search any profile by username or nickname (unverified and
 * suspended users included) and open their page. A plain GET form (`?q=`), no search-as-you-type:
 * it's a tool. `deleted` = username of an account that was just deleted (notice). Render inside
 * the panel gate (reads cookies).
 */
export async function DevProfileSearch({ query, deleted }: { query: string; deleted?: string }) {
  const viewer = await getCurrentUser();

  return (
    <section aria-labelledby="dev-users-heading" className="flex flex-col gap-6">
      {deleted && (
        <FormAlert tone="success">
          <p>The account of @{deleted} was deleted.</p>
        </FormAlert>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="dev-users-heading" className="text-h3 text-foreground flex items-center gap-2">
            <SearchIcon className="text-gold-400 size-5" />
            Find a user
          </h2>
          <p className="text-muted max-w-2xl text-sm">
            Open anyone&apos;s page to moderate their profile, give them tags or a special title,
            and (for devs) see their account and listening data.
          </p>
        </div>
        {viewer && (
          <Link
            href={devProfileHref(viewer.id)}
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            <ProfileIcon className="size-4" />
            Your own page
          </Link>
        )}
      </div>

      <Form action="/dev" role="search" className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Input
          key={query}
          id="dev-profile-search"
          name="q"
          type="search"
          label="Username or nickname"
          hint={`At least ${FAN_QUERY_MIN} characters. Unverified and suspended users are included.`}
          defaultValue={query}
          maxLength={FAN_QUERY_MAX + 10}
          autoComplete="off"
          spellCheck={false}
          className="flex-1"
        />
        <Button type="submit" className="sm:mt-7">
          <SearchIcon className="size-4" />
          Search
        </Button>
      </Form>

      <Suspense key={query} fallback={<Skeleton className="h-48 w-full" />}>
        <DevSearchResults query={query} viewerId={viewer?.id ?? null} />
      </Suspense>
    </section>
  );
}

async function DevSearchResults({ query, viewerId }: { query: string; viewerId: string | null }) {
  const result = await devSearchProfiles(query);

  let summary = "";
  // Hidden summaries are still announced; the visible body says the same thing.
  let summaryVisible = true;
  let body: ReactNode = null;

  switch (result.status) {
    case "empty":
      return null;
    case "too-short":
      summary = `Type at least ${FAN_QUERY_MIN} characters to search.`;
      break;
    case "error":
      body = (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't search right now"
          description="Something went wrong, or your role was removed. Try again in a moment."
        />
      );
      summary = "Couldn't search right now.";
      summaryVisible = false;
      break;
    case "ok":
      if (result.total === 0) {
        summary = "No profiles found.";
        summaryVisible = false;
        body = (
          <EmptyState
            icon={<SearchIcon />}
            title="No profiles found"
            description={`Nobody matches “${result.query}”.`}
          />
        );
        break;
      }
      summary =
        result.total > result.entries.length
          ? `Showing the top ${DEV_SEARCH_LIMIT} of ${result.total.toLocaleString("en-US")} profiles. Type more to narrow it down.`
          : `${result.total} ${result.total === 1 ? "profile" : "profiles"} found`;
      body = (
        <Card>
          <ul aria-label="Profiles" className="divide-border divide-y">
            {result.entries.map((entry) => {
              const name = entry.nickname || entry.username;
              return (
                <li key={entry.id}>
                  <Link
                    href={devProfileHref(entry.id)}
                    className="group hover:bg-surface-raised flex items-center gap-3 px-4 py-3 transition-colors sm:px-6"
                  >
                    <Avatar name={name} src={entry.avatarUrl} size="md" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-foreground group-hover:text-gold-300 truncate font-semibold transition-colors">
                        {name}
                      </span>
                      <span className="text-muted truncate text-sm">@{entry.username}</span>
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                      {entry.id === viewerId && <Badge variant="outline">You</Badge>}
                      {entry.role && <Badge variant="gold">{STAFF_ROLE_LABELS[entry.role]}</Badge>}
                      {entry.suspended && <Badge variant="crimson">Suspended</Badge>}
                      {!entry.verified && <Badge variant="crimson">Unverified</Badge>}
                      <span className="text-subtle text-xs">
                        {entry.tagCount === 0
                          ? "No tags"
                          : `${entry.tagCount} ${entry.tagCount === 1 ? "tag" : "tags"}`}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      );
      break;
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
