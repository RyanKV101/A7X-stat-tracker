"use client";

import { useState, useTransition, type FormEvent } from "react";

import { updateStatsVisibility, type StatsVisibilityState } from "@/app/profile/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { CheckIcon } from "@/components/icons";
import { Button, Card, CardContent, CardHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  STATS_KIND_LABELS,
  STATS_KINDS,
  STATS_VISIBILITIES,
  STATS_VISIBILITY_LABELS,
  type StatsKind,
  type StatsVisibility,
  type StatsVisibilitySettings,
} from "@/lib/profile/stats-visibility";

/** Anchor of this section. Since #37 it has its own page, Settings > Privacy (`/settings/privacy`). */
export const PRIVACY_SECTION_ID = "privacy";

/**
 * Who can see my stats (#32): a radio group per kind (listening, quiz) with everyone / followers
 * only / only me, saved together. The listener title stays visible either way (Ryan's choice).
 *
 * Submits through `onSubmit` + a transition instead of `<form action>`: React resets a form after
 * a form action, which put the radios back on the values from page load until the next reload.
 */
export function ProfilePrivacyForm({ settings }: { settings: StatsVisibilitySettings }) {
  const [state, setState] = useState<StatsVisibilityState>({ status: "idle" });
  const [values, setValues] = useState<StatsVisibilitySettings>(settings);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await updateStatsVisibility(state, formData);
      setState(next);
      if (next.status === "success") setDirty(false);
    });
  }

  function choose(kind: StatsKind, value: StatsVisibility) {
    setValues((current) => ({ ...current, [kind]: value }));
    setDirty(true);
  }

  return (
    <section
      id={PRIVACY_SECTION_ID}
      aria-labelledby="profile-privacy-heading"
      className="scroll-mt-24"
    >
      <Card>
        <CardHeader>
          <h2 id="profile-privacy-heading" className="text-h3 text-foreground">
            Privacy
          </h2>
          <p className="text-muted text-sm">
            Choose who can see your stats on your profile. Your listener title, name, pictures and
            bio stay visible to everyone, and you always see all your own stats.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-6">
            {STATS_KINDS.map((kind) => (
              <VisibilityGroup
                key={kind}
                kind={kind}
                value={values[kind]}
                error={state.status === "error" ? state.fieldErrors?.[kind] : undefined}
                onChange={(value) => choose(kind, value)}
              />
            ))}

            {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}
            {state.status === "success" && !dirty && state.message && (
              <FormAlert tone="success">{state.message}</FormAlert>
            )}

            <div>
              <Button type="submit" aria-disabled={pending}>
                {pending ? "Saving…" : "Save privacy settings"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}

function VisibilityGroup({
  kind,
  value,
  error,
  onChange,
}: {
  kind: StatsKind;
  value: StatsVisibility;
  error?: string;
  onChange: (value: StatsVisibility) => void;
}) {
  const labels = STATS_KIND_LABELS[kind];
  const descriptionId = `${kind}-visibility-description`;
  const errorId = `${kind}-visibility-error`;

  return (
    <fieldset
      className="flex flex-col gap-3"
      aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
    >
      <legend className="text-foreground mb-1 font-medium">
        Who can see my {labels.title.toLowerCase()}?
      </legend>
      <p id={descriptionId} className="text-subtle -mt-2 text-xs">
        {labels.description}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {STATS_VISIBILITIES.map((option) => {
          const id = `${kind}-visibility-${option}`;
          const { label, hint } = STATS_VISIBILITY_LABELS[option];
          return (
            <label
              key={option}
              htmlFor={id}
              className={cn(
                "group relative flex cursor-pointer flex-col gap-1 rounded-sm border p-4 transition-colors",
                "border-border-strong bg-ink-950 hover:border-bone-400",
                "has-checked:border-gold-400 has-checked:bg-surface-raised",
                "has-focus-visible:shadow-glow-gold",
              )}
            >
              <input
                type="radio"
                id={id}
                name={kind}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                aria-describedby={`${id}-hint`}
                className="sr-only"
              />
              <span className="text-foreground flex items-center justify-between gap-2 text-sm font-medium">
                {label}
                <CheckIcon
                  aria-hidden="true"
                  className="text-gold-300 invisible size-4 group-has-checked:visible"
                />
              </span>
              <span id={`${id}-hint`} className="text-muted text-xs">
                {hint}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="text-danger text-xs">
          {error}
        </p>
      )}
    </fieldset>
  );
}
