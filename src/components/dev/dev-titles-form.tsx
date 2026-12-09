"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { saveListenerTitles } from "@/app/dev/content-actions";
import { FormAlert } from "@/components/auth/form-alert";
import { CheckIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { ListenerTitleEmblem } from "@/components/stats/listener-title";
import { Badge, Button, Input, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  newTierDraft,
  readTierDrafts,
  removedTiers,
  TIER_NAME_MAX,
  tierCountError,
  tierFieldOrder,
  toTierDrafts,
  type TierDraft,
  type TierField,
} from "@/lib/dev/listener-titles";
import {
  LISTENING_RANGE_LABELS,
  LISTENING_RANGES,
  type ListeningRange,
} from "@/lib/stats/listening-stats";
import {
  LISTENER_EMBLEM_LABELS,
  LISTENER_EMBLEMS,
  LISTENER_TIERS_MAX,
  LISTENER_TIERS_MIN,
  tierNumeral,
  type ListenerEmblem,
  type ListenerTierConfig,
} from "@/lib/stats/listener-title";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

type Errors = Partial<Record<TierField | "count", string>>;

/**
 * The listener title ladder (#35; add/remove + emblem colours since #38, owner + devs): 3-15
 * tiers, lowest first, each with a name, an emblem colour and the minimum minutes per range.
 * Tiers can be added between any two tiers (minutes suggested halfway) and removed; nothing is
 * stored until "Save". Saving with removed tiers asks first and says where their special titles
 * go (same rule as `dev_save_listener_titles`). Submits via `onSubmit` (no form reset, see #32).
 */
export function DevTitlesForm({
  tiers,
  specialCounts,
}: {
  tiers: ListenerTierConfig[];
  /** Special titles per tier id. */
  specialCounts: Record<number, number>;
}) {
  const id = useId();
  const [drafts, setDrafts] = useState<TierDraft[]>(() => toTierDrafts(tiers));
  const [errors, setErrors] = useState<Errors>({});
  const [confirming, setConfirming] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const nextKey = useRef(0);
  const { pending, result, setResult, run } = useDevAction();
  const fieldId = (field: TierField) => `${id}-${field}`;

  const removed = removedTiers(tiers, drafts, specialCounts);
  const canAdd = drafts.length < LISTENER_TIERS_MAX;
  const canRemove = drafts.length > LISTENER_TIERS_MIN;

  // Focus moves after the list changed (the new element only exists after the commit).
  useEffect(() => {
    if (focus) document.getElementById(focus.id)?.focus();
  }, [focus]);

  function moveFocus(elementId: string) {
    setFocus((current) => ({ id: elementId, n: (current?.n ?? 0) + 1 }));
  }

  function edited() {
    if (result) setResult(null);
  }

  function change(key: string, field: "name" | "emblem" | ListeningRange, value: string) {
    const index = drafts.findIndex((d) => d.key === key);
    setDrafts((current) =>
      current.map((d) =>
        d.key !== key
          ? d
          : field === "name"
            ? { ...d, name: value }
            : field === "emblem"
              ? { ...d, emblem: value as ListenerEmblem }
              : { ...d, minutes: { ...d.minutes, [field]: value } },
      ),
    );
    setErrors((current) => {
      const copy = { ...current };
      delete copy[`${field}-${key}`];
      // The next tier's "must be more than" depends on this one.
      const above = drafts[index + 1];
      if (field !== "name" && field !== "emblem" && above) delete copy[`${field}-${above.key}`];
      return copy;
    });
    edited();
  }

  function add(index: number) {
    if (!canAdd) return;
    const key = `new-${++nextKey.current}`;
    setDrafts((current) => [
      ...current.slice(0, index),
      newTierDraft(current, index, key),
      ...current.slice(index),
    ]);
    if (!tierCountError(drafts.length + 1)) {
      setErrors((current) => {
        const copy = { ...current };
        delete copy.count;
        return copy;
      });
    }
    setAnnouncement(`Added a new tier ${tierNumeral(index + 1)}. Give it a name.`);
    moveFocus(fieldId(`name-${key}`));
    edited();
  }

  function remove(key: string) {
    if (!canRemove) return;
    const index = drafts.findIndex((d) => d.key === key);
    const draft = drafts[index];
    const rest = drafts.filter((d) => d.key !== key);
    setDrafts(rest);
    setErrors((current) => {
      const copy: Errors = {};
      for (const [field, message] of Object.entries(current) as [TierField | "count", string][]) {
        if (field === "count" || field.endsWith(`-${key}`)) continue;
        // Rising-minutes errors may not apply anymore; they come back on save.
        if (!field.startsWith("name-") && message.startsWith("Must be more than")) continue;
        copy[field] = message;
      }
      return copy;
    });
    const name = draft.name.trim() || `tier ${tierNumeral(index + 1)}`;
    setAnnouncement(
      draft.id === null ? `Removed ${name}.` : `Removed ${name}. It's deleted when you save.`,
    );
    const neighbour = rest[Math.min(index, rest.length - 1)];
    moveFocus(fieldId(`name-${neighbour.key}`));
    edited();
  }

  /** Puts a removed saved tier back where it was among the tiers that are still saved ones. */
  function putBack(tierId: number) {
    const saved = tiers.find((t) => t.id === tierId);
    if (!saved || !canAdd) return;
    const restored = toTierDrafts([saved])[0];
    const lowerKept = tiers
      .filter((t) => t.level < saved.level)
      .map((t) => drafts.findIndex((d) => d.id === t.id))
      .filter((i) => i >= 0);
    const index = lowerKept.length ? Math.max(...lowerKept) + 1 : 0;
    setDrafts((current) => [...current.slice(0, index), restored, ...current.slice(index)]);
    setAnnouncement(`Put ${saved.title} back.`);
    moveFocus(fieldId(`name-${restored.key}`));
    edited();
  }

  function check(): boolean {
    const read = readTierDrafts(drafts);
    if (!read.errors) return true;
    setErrors(read.errors);
    if (read.errors.count) {
      moveFocus(`${id}-count`);
    } else {
      const first = tierFieldOrder(drafts).find((f) => read.errors[f]);
      if (first) moveFocus(fieldId(first));
    }
    return false;
  }

  function save() {
    run(
      () => saveListenerTitles(drafts),
      () => setConfirming(false),
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !check()) return;
    if (removed.length) setConfirming(true);
    else save();
  }

  const movedTotal = removed.reduce((sum, r) => sum + r.specialTitles, 0);

  return (
    <form onSubmit={submit} noValidate aria-label="Listener titles" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-muted text-sm">
          <span className="text-foreground font-semibold">{drafts.length}</span> of{" "}
          {LISTENER_TIERS_MAX} tiers · lowest first · at least {LISTENER_TIERS_MIN}
        </p>
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
      {errors.count && (
        <div id={`${id}-count`} tabIndex={-1} className="outline-none">
          <FormAlert tone="error">
            <p>{errors.count}</p>
          </FormAlert>
        </div>
      )}

      <ol className="flex flex-col">
        {drafts.map((draft, index) => {
          const numeral = tierNumeral(index + 1);
          const specials = draft.id !== null ? (specialCounts[draft.id] ?? 0) : 0;
          return (
            <li key={draft.key} className="flex flex-col">
              <InsertButton
                index={index}
                below={drafts[index - 1]}
                above={draft}
                hidden={!canAdd}
                onAdd={add}
              />
              <fieldset className="border-border flex flex-col gap-4 rounded-sm border p-4">
                <legend className="text-foreground flex items-center gap-2 px-1 text-sm font-semibold">
                  <ListenerTitleEmblem
                    emblem={draft.emblem}
                    level={index + 1}
                    className="h-7 w-6"
                  />
                  Tier {numeral}
                  {draft.id === null && <Badge variant="gold">New</Badge>}
                </legend>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-subtle text-xs">
                    {specials > 0
                      ? `${specials} special ${specials === 1 ? "title uses" : "titles use"} this tier.`
                      : draft.id === null
                        ? "Not saved yet."
                        : "No special titles on this tier."}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(draft.key)}
                    aria-disabled={!canRemove || pending}
                    aria-describedby={canRemove ? undefined : `${id}-min-note`}
                    className={cn(disabledLook, "gap-1.5")}
                  >
                    <TrashIcon aria-hidden="true" className="size-3.5 shrink-0" />
                    Remove
                    <span className="sr-only"> tier {numeral}</span>
                  </Button>
                </div>
                <Input
                  id={fieldId(`name-${draft.key}`)}
                  label="Name"
                  value={draft.name}
                  onChange={(event) => change(draft.key, "name", event.target.value)}
                  error={errors[`name-${draft.key}`]}
                  maxLength={TIER_NAME_MAX * 2}
                  autoComplete="off"
                />
                <EmblemPicker
                  name={`${id}-emblem-${draft.key}`}
                  value={draft.emblem}
                  level={index + 1}
                  error={errors[`emblem-${draft.key}`]}
                  errorId={fieldId(`emblem-${draft.key}`)}
                  onChange={(emblem) => change(draft.key, "emblem", emblem)}
                />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {LISTENING_RANGES.map((range) => (
                    <Input
                      key={range}
                      id={fieldId(`${range}-${draft.key}`)}
                      label={`${LISTENING_RANGE_LABELS[range]} (min.)`}
                      inputMode="numeric"
                      value={draft.minutes[range]}
                      onChange={(event) => change(draft.key, range, event.target.value)}
                      error={errors[`${range}-${draft.key}`]}
                      autoComplete="off"
                    />
                  ))}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      <InsertButton
        index={drafts.length}
        below={drafts[drafts.length - 1]}
        hidden={!canAdd}
        onAdd={add}
      />
      <p id={`${id}-min-note`} className="text-subtle text-xs">
        {canAdd
          ? `Minutes must rise from tier to tier in every range. A new tier gets minutes halfway between its neighbours where there's room.`
          : `That's the most tiers there can be (${LISTENER_TIERS_MAX}). Remove one to add another.`}
        {!canRemove &&
          ` There must be at least ${LISTENER_TIERS_MIN} tiers, so none can be removed.`}
      </p>

      {removed.length > 0 && (
        <section
          aria-labelledby={`${id}-removed`}
          className="border-crimson-800 bg-crimson-900/30 flex flex-col gap-3 rounded-sm border p-4"
        >
          <h3 id={`${id}-removed`} className="text-foreground text-sm font-semibold">
            Removed when you save
          </h3>
          <ul className="flex flex-col gap-2">
            {removed.map((tier) => (
              <li
                key={tier.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="text-muted">
                  <span className="text-foreground font-medium">{tier.title}</span>
                  {tier.specialTitles > 0 &&
                    ` · ${tier.specialTitles} special ${tier.specialTitles === 1 ? "title moves" : "titles move"} to ${tier.movesTo}`}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => putBack(tier.id)}
                  aria-disabled={!canAdd || pending}
                  className={disabledLook}
                >
                  Put back<span className="sr-only"> {tier.title}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result && !confirming && <DevResult result={result} />}
      <div>
        <Button type="submit" aria-disabled={pending} className={disabledLook}>
          {pending && !confirming ? "Saving…" : "Save listener titles"}
        </Button>
      </div>

      <Modal
        open={confirming}
        onClose={() => {
          if (!pending) setConfirming(false);
        }}
        title={
          removed.length === 1
            ? `Remove ${removed[0].title}?`
            : `Remove ${removed.length} listener titles?`
        }
        description="Fans who earned a removed title get the tier below it (or the next one up). This can't be undone, but you can add a tier again later."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)} aria-disabled={pending}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={save}
              aria-disabled={pending}
              className={disabledLook}
            >
              {pending ? "Saving…" : "Save and remove"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <ul className="text-muted flex list-disc flex-col gap-1 pl-5">
            {removed.map((tier) => (
              <li key={tier.id}>
                <span className="text-foreground">{tier.title}</span>
                {tier.specialTitles > 0
                  ? `: ${tier.specialTitles} special ${tier.specialTitles === 1 ? "title moves" : "titles move"} to ${tier.movesTo}.`
                  : ": no special titles use it."}
              </li>
            ))}
          </ul>
          {movedTotal > 0 && (
            <p className="text-subtle text-xs">
              Special titles with their own text keep it; they only get the new tier&apos;s emblem.
            </p>
          )}
          {result?.status === "error" && <DevResult result={result} />}
        </div>
      </Modal>
    </form>
  );
}

/** "Add a tier" between two tiers (or below the lowest / above the top). */
function InsertButton({
  index,
  below,
  above,
  hidden,
  onAdd,
}: {
  index: number;
  below?: TierDraft;
  above?: TierDraft;
  hidden: boolean;
  onAdd: (index: number) => void;
}) {
  if (hidden) return <div className="h-3" aria-hidden="true" />;
  const name = (draft: TierDraft | undefined, n: number) =>
    draft?.name.trim() || `tier ${tierNumeral(n)}`;
  const where =
    below && above
      ? `between ${name(below, index)} and ${name(above, index + 1)}`
      : below
        ? `above ${name(below, index)}`
        : `below ${name(above, 1)}`;
  return (
    <div className="group flex items-center gap-2 py-1.5">
      <span aria-hidden="true" className="bg-border h-px flex-1" />
      <button
        type="button"
        onClick={() => onAdd(index)}
        aria-label={`Add a tier ${where}`}
        className="text-subtle hover:text-gold-300 focus-visible:text-gold-300 hover:border-gold-700 border-border inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors"
      >
        <PlusIcon aria-hidden="true" className="size-3 shrink-0" />
        Add a tier
      </button>
      <span aria-hidden="true" className="bg-border h-px flex-1" />
    </div>
  );
}

/** The 8 emblem colours as radio cards (same pattern as #32's privacy radios). */
function EmblemPicker({
  name,
  value,
  level,
  error,
  errorId,
  onChange,
}: {
  name: string;
  value: ListenerEmblem;
  level: number;
  error?: string;
  errorId: string;
  onChange: (emblem: ListenerEmblem) => void;
}) {
  return (
    <fieldset aria-describedby={error ? `${errorId}-error` : undefined}>
      <legend className="text-foreground mb-2 text-sm font-medium">Emblem colour</legend>
      <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
        {LISTENER_EMBLEMS.map((emblem, i) => (
          <label
            key={emblem}
            className={cn(
              "group relative flex cursor-pointer flex-col items-center gap-1 rounded-sm border px-1 py-2 text-xs transition-colors",
              "border-border-strong bg-ink-950 text-muted hover:border-bone-400",
              "has-checked:border-gold-400 has-checked:bg-surface-raised has-checked:text-foreground",
              "has-focus-visible:shadow-glow-gold",
            )}
          >
            <input
              type="radio"
              name={name}
              value={emblem}
              checked={value === emblem}
              onChange={() => onChange(emblem)}
              id={i === 0 ? errorId : undefined}
              className="sr-only"
            />
            <ListenerTitleEmblem emblem={emblem} level={level} className="h-8 w-7" />
            <span className="text-center leading-tight">{LISTENER_EMBLEM_LABELS[emblem]}</span>
            <CheckIcon
              aria-hidden="true"
              className="text-gold-300 invisible absolute top-1 right-1 size-3 group-has-checked:visible"
            />
          </label>
        ))}
      </div>
      {error && (
        <p id={`${errorId}-error`} className="text-danger mt-1.5 text-xs">
          {error}
        </p>
      )}
    </fieldset>
  );
}
