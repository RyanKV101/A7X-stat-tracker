"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  FAN_QUERY_MAX,
  FAN_QUERY_MIN,
  fanSearchHref,
  normalizeFanQuery,
} from "@/lib/social/search-query";

/** Wait this long after the last keystroke before searching. */
const TYPING_DELAY_MS = 300;

/**
 * Search box on `/fans` (#31). Searches while you type (debounced) by replacing `?q=` in the URL,
 * which re-renders the server results passed in as `children`; old results stay (dimmed) until
 * the new ones are ready. Enter searches right away. Without JavaScript the form is a plain GET
 * to `/fans?q=`.
 */
export function FanSearchBox({ query, children }: { query: string; children: ReactNode }) {
  const router = useRouter();
  const [value, setValue] = useState(query);
  const [pending, startTransition] = useTransition();
  /** The (normalized) query we last sent to the URL. */
  const requested = useRef(query);
  const timer = useRef<number | undefined>(undefined);

  // The URL changed without us (Fans link in the nav, back/forward): show that query. Skipped
  // while our own search is waiting or loading, so a slow result never overwrites fresh typing.
  useEffect(() => {
    if (pending || timer.current !== undefined || query === requested.current) return;
    requested.current = query;
    setValue(query);
  }, [query, pending]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function search(next: string, delay: number) {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const run = () => {
      timer.current = undefined;
      const q = normalizeFanQuery(next);
      if (q === requested.current) return;
      requested.current = q;
      startTransition(() => router.replace(fanSearchHref(q), { scroll: false }));
    };
    if (delay > 0) timer.current = window.setTimeout(run, delay);
    else run();
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        role="search"
        aria-label="Search fans"
        action="/fans"
        className="border-border bg-surface rounded-lg border p-4 sm:p-5"
        onSubmit={(event) => {
          event.preventDefault();
          search(value, 0);
        }}
      >
        <Input
          id="fan-search"
          name="q"
          type="search"
          label="Username or nickname"
          hint={`At least ${FAN_QUERY_MIN} characters. Results update as you type.`}
          placeholder="e.g. DevBat"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={FAN_QUERY_MAX + 10}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            search(event.target.value, TYPING_DELAY_MS);
          }}
        />
      </form>

      <div
        aria-busy={pending || undefined}
        className={cn("transition-opacity duration-200", pending && "opacity-60")}
      >
        {children}
      </div>
    </div>
  );
}
