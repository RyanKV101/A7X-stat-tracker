"use client";

import { useId, useState, type FormEvent } from "react";

import { clearSpecialTitle, setSpecialTitle } from "@/app/dev/user-actions";
import { CheckIcon } from "@/components/icons";
import { ListenerTitleBadge, ListenerTitleEmblem } from "@/components/stats/listener-title";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { normalizeTitleLabel, TITLE_LABEL_MAX, titleLabelError } from "@/lib/dev/moderation";
import { charCount } from "@/lib/profile/validation";
import type { TitleOverride } from "@/lib/profile/title-override";
import {
  specialListenerTitle,
  tierNumeral,
  type ListenerTierConfig,
} from "@/lib/stats/listener-title";

import { DevActionButton, DevResult, disabledLook, useDevAction } from "./dev-action";

/**
 * Special listener title on the user page (#34, every staff role): a tier (emblem, and the title
 * when no text is given) and optional custom text, with a live preview of the profile badge.
 */
export function DevSpecialTitleForm({
  userId,
  name,
  current,
  tiers,
}: {
  userId: string;
  name: string;
  current: TitleOverride | null;
  /** The listener titles from the database (#35). */
  tiers: readonly ListenerTierConfig[];
}) {
  const id = useId();
  // The tier's id (#38). Starts on the current special title's tier, else the top tier.
  const [tier, setTier] = useState(
    () =>
      (current && (tiers.find((t) => t.id === current.tierId) ?? tiers[current.level - 1])?.id) ??
      tiers[tiers.length - 1].id,
  );
  const picked = tiers.find((t) => t.id === tier) ?? tiers[tiers.length - 1];
  const [label, setLabel] = useState(current?.label ?? "");
  const [labelError, setLabelError] = useState<string | null>(null);
  const { pending, result, setResult, run } = useDevAction();
  const labelId = `${id}-label`;
  const normalized = normalizeTitleLabel(label);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const problem = titleLabelError(normalized);
    if (problem) {
      setLabelError(problem);
      document.getElementById(labelId)?.focus();
      return;
    }
    run(() => setSpecialTitle(userId, String(tier), label));
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted text-sm">
        {current ? (
          <>
            {name} has a special title now:{" "}
            <span className="ml-1 inline-flex align-middle">
              <ListenerTitleBadge title={specialListenerTitle(current, tiers)} />
            </span>
          </>
        ) : (
          `${name} shows the lifetime title they earned. Give them a special one below.`
        )}
      </p>

      <form
        onSubmit={submit}
        noValidate
        aria-label="Special listener title"
        className="flex flex-col gap-4"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="text-foreground mb-2 text-sm font-medium">Tier</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tiers.map((option) => {
              const level = option.level;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "group relative flex cursor-pointer items-center gap-2 rounded-sm border p-2 text-xs transition-colors",
                    "border-border-strong bg-ink-950 text-foreground hover:border-bone-400",
                    "has-checked:border-gold-400 has-checked:bg-surface-raised",
                    "has-focus-visible:shadow-glow-gold",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-tier`}
                    value={option.id}
                    checked={tier === option.id}
                    onChange={() => {
                      setTier(option.id);
                      if (result) setResult(null);
                    }}
                    className="sr-only"
                  />
                  <ListenerTitleEmblem emblem={option.emblem} level={level} className="h-7 w-6" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-subtle">Tier {tierNumeral(level)}</span>
                    <span className="truncate font-medium">{option.title}</span>
                  </span>
                  <CheckIcon
                    aria-hidden="true"
                    className="text-gold-300 invisible size-3.5 shrink-0 group-has-checked:visible"
                  />
                </label>
              );
            })}
          </div>
        </fieldset>

        <Input
          id={labelId}
          label="Own text (optional)"
          hint={`Leave empty to use the tier's name. ${charCount(normalized)} / ${TITLE_LABEL_MAX}`}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
            setLabelError(null);
            if (result) setResult(null);
          }}
          error={
            labelError ??
            (result?.status === "error" && result.field === "label" ? result.message : undefined)
          }
          autoComplete="off"
          spellCheck={false}
          maxLength={TITLE_LABEL_MAX * 2}
        />

        <div className="flex flex-col gap-2">
          <span className="text-subtle text-xs" id={`${id}-preview`}>
            Preview
          </span>
          <div role="group" aria-labelledby={`${id}-preview`}>
            <ListenerTitleBadge
              title={specialListenerTitle(
                { tierId: picked.id, level: picked.level, label: normalized || null },
                tiers,
              )}
            />
          </div>
        </div>

        {result && !(result.status === "error" && result.field === "label") && (
          <DevResult result={result} />
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" aria-disabled={pending} className={disabledLook}>
            {pending ? "Saving…" : current ? "Save special title" : "Give special title"}
          </Button>
        </div>
      </form>

      {current && (
        <div className="border-border border-t pt-5">
          <DevActionButton
            action={clearSpecialTitle.bind(null, userId)}
            variant="ghost"
            confirm={{
              title: `Remove ${name}'s special title?`,
              description: "Their profile shows the lifetime title they earned again.",
              confirmLabel: "Remove special title",
            }}
          >
            Remove special title
          </DevActionButton>
        </div>
      )}
    </div>
  );
}
