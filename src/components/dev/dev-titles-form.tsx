"use client";

import { useId, useState, type FormEvent } from "react";

import { updateListenerTitles } from "@/app/dev/content-actions";
import { ListenerTitleEmblem } from "@/components/stats/listener-title";
import { Button, Input } from "@/components/ui";
import {
  readTierDrafts,
  TIER_NAME_MAX,
  toTierDrafts,
  type TierDraft,
  type TierField,
} from "@/lib/dev/listener-titles";
import {
  LISTENING_RANGE_LABELS,
  LISTENING_RANGES,
  type ListeningRange,
} from "@/lib/stats/listening-stats";
import { tierNumeral, type ListenerTierConfig } from "@/lib/stats/listener-title";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

/**
 * The 8 listener titles (#35, owner + devs): a name and the minimum minutes per range for each
 * tier, saved together (minutes must rise from tier to tier in every range). Same rules as
 * `dev_update_listener_titles`. Submits via `onSubmit` (no form reset, see #32).
 */
export function DevTitlesForm({ tiers }: { tiers: ListenerTierConfig[] }) {
  const id = useId();
  const [drafts, setDrafts] = useState<TierDraft[]>(() => toTierDrafts(tiers));
  const [errors, setErrors] = useState<Partial<Record<TierField, string>>>({});
  const { pending, result, setResult, run } = useDevAction();
  const fieldId = (field: TierField) => `${id}-${field}`;

  function change(level: number, field: "name" | ListeningRange, value: string) {
    setDrafts((current) =>
      current.map((d) =>
        d.level !== level
          ? d
          : field === "name"
            ? { ...d, name: value }
            : { ...d, minutes: { ...d.minutes, [field]: value } },
      ),
    );
    setErrors((current) => {
      const copy = { ...current };
      delete copy[`${field}-${level}`];
      // The next tier's "must be more than" depends on this one.
      if (field !== "name") delete copy[`${field}-${level + 1}`];
      return copy;
    });
    if (result) setResult(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const read = readTierDrafts(drafts);
    if (read.errors) {
      setErrors(read.errors);
      const first = drafts
        .flatMap((d) => [`name-${d.level}`, ...LISTENING_RANGES.map((r) => `${r}-${d.level}`)])
        .find((f) => read.errors[f as TierField]);
      if (first) document.getElementById(fieldId(first as TierField))?.focus();
      return;
    }
    run(() => updateListenerTitles(drafts));
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Listener titles" className="flex flex-col gap-5">
      <ol className="flex flex-col gap-4">
        {drafts.map((draft) => (
          <li key={draft.level}>
            <fieldset className="border-border flex flex-col gap-4 rounded-sm border p-4">
              <legend className="text-foreground flex items-center gap-2 px-1 text-sm font-semibold">
                <ListenerTitleEmblem level={draft.level} className="h-7 w-6" />
                Tier {tierNumeral(draft.level)}
              </legend>
              <Input
                id={fieldId(`name-${draft.level}`)}
                label="Name"
                value={draft.name}
                onChange={(event) => change(draft.level, "name", event.target.value)}
                error={errors[`name-${draft.level}`]}
                maxLength={TIER_NAME_MAX * 2}
                autoComplete="off"
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {LISTENING_RANGES.map((range) => (
                  <Input
                    key={range}
                    id={fieldId(`${range}-${draft.level}`)}
                    label={`${LISTENING_RANGE_LABELS[range]} (min.)`}
                    inputMode="numeric"
                    value={draft.minutes[range]}
                    onChange={(event) => change(draft.level, range, event.target.value)}
                    error={errors[`${range}-${draft.level}`]}
                    autoComplete="off"
                  />
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      {result && <DevResult result={result} />}
      <div>
        <Button type="submit" aria-disabled={pending} className={disabledLook}>
          {pending ? "Saving…" : "Save listener titles"}
        </Button>
      </div>
    </form>
  );
}
