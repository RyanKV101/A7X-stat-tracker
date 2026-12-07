import Form from "next/form";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AlertIcon, SearchIcon, TagIcon } from "@/components/icons";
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
import { DEV_SEARCH_LIMIT, devSearchProfiles } from "@/lib/dev/search";
import { FAN_QUERY_MAX, FAN_QUERY_MIN } from "@/lib/social/search-query";

/** Link to a profile's tag page in the dev panel. */
export function devProfileHref(profileId: string) {
  return `/dev/profiles/${profileId}`;
}

/**
 * "Profile tags" on `/dev` (#33): search any profile by username or nickname (unverified sign-ups
 * included) and open its tag page. A plain GET form (`?q=`), no search-as-you-type: it's a tool.
 * Render inside the dev gate (reads cookies).
 */
export async function DevProfileSearch({ query }: { query: string }) {
  const viewer = await getCurrentUser();

  return (
    <section aria-labelledby="dev-tags-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="dev-tags-heading" className="text-h3 text-foreground flex items-center gap-2">
            <TagIcon className="text-gold-400 size-5" />
            Profile tags
          </h2>
          <p className="text-muted max-w-2xl text-sm">
            Give any profile up to 6 tags with your own text, like “Founder” or “Beta tester”. Tags
            show on the profile for everyone.
          </p>
        </div>
        {viewer && (
          <Link
            href={devProfileHref(viewer.id)}
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            <TagIcon className="size-4" />
            Tag your own profile
          </Link>
        )}
      </div>

      <Form action="/dev" role="search" className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Input
          key={query}
          id="dev-profile-search"
          name="q"
          type="search"
          label="Find a profile"
          hint={`Username or nickname, at least ${FAN_QUERY_MIN} characters. Unverified sign-ups are included.`}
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
          description="Something went wrong, or your dev role was removed. Try again in a moment."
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
