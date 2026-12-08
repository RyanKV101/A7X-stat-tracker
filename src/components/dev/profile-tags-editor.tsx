"use client";

import { useEffect, useId, useState, useTransition, type FormEvent } from "react";

import {
  addProfileTag,
  removeProfileTag,
  reorderProfileTags,
  updateProfileTag,
  type TagActionResult,
} from "@/app/dev/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EditIcon, TrashIcon } from "@/components/icons";
import { ProfileTagList, ProfileTagPill } from "@/components/profile/profile-tags";
import { Button, Card, CardContent, CardHeader, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  hasProfileTagLabel,
  moveProfileTag,
  normalizeProfileTagLabel,
  PROFILE_TAG_LABEL_MAX,
  PROFILE_TAG_LIMIT,
  PROFILE_TAG_STYLE_LABELS,
  PROFILE_TAG_STYLES,
  profileTagLabelError,
  profileTagLabelLength,
  type ProfileTag,
  type ProfileTagStyle,
} from "@/lib/dev/profile-tags";

type Notice = { tone: "success" | "error"; text: string } | null;

/** Runs a server action; a failed request (offline, deploy in between) becomes an error result. */
async function attempt(action: Promise<TagActionResult>): Promise<TagActionResult> {
  try {
    return await action;
  } catch {
    return {
      status: "error",
      message: "Couldn't reach the server. Check your connection and try again.",
    };
  }
}

const disabledLook = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/**
 * Tag editor on `/dev/profiles/<id>` (#33): preview, the tags in order with move up / down, edit
 * and remove, and a form to add one. Every change is a server action (role checked, audit logged
 * in the database) that returns the profile's current tags. One change at a time; buttons use
 * `aria-disabled` while saving so focus stays where it was. Submits through `onSubmit` (not
 * `<form action>`, which resets controlled inputs, see #32).
 */
export function ProfileTagsEditor({
  profileId,
  profileName,
  initialTags,
}: {
  profileId: string;
  profileName: string;
  initialTags: ProfileTag[];
}) {
  const [tags, setTags] = useState(initialTags);
  const [notice, setNotice] = useState<Notice>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Move focus once the list re-rendered (e.g. to the moved tag's button, or the heading after a
  // removal), so keyboard users don't lose their place. A new object per request, so asking for
  // the same element twice still moves focus.
  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus();
  }, [focusRequest]);
  const setFocusTarget = (id: string) => setFocusRequest({ id });

  /** Applies a result to the list; returns it so forms can show field errors. */
  function apply(result: TagActionResult, success: string) {
    if (result.status === "ok") {
      setTags(result.tags);
      setNotice({ tone: "success", text: success });
    } else {
      if (result.tags) setTags(result.tags);
      // Field errors are shown by the form itself.
      setNotice(result.field ? null : { tone: "error", text: result.message });
    }
    return result;
  }

  function move(tag: ProfileTag, direction: -1 | 1) {
    if (pending) return;
    const ids = tags.map((t) => t.id);
    const next = moveProfileTag(ids, tag.id, direction);
    if (next === ids) return;
    const button = direction === -1 ? "up" : "down";
    startTransition(async () => {
      const result = apply(
        await attempt(reorderProfileTags(profileId, next)),
        `Moved “${tag.label}” ${button}.`,
      );
      if (result.status === "ok") {
        // Keep focus on the same button; at the edge it's disabled, so use the other one.
        const index = next.indexOf(tag.id);
        const atEdge = direction === -1 ? index === 0 : index === next.length - 1;
        setFocusTarget(`tag-${tag.id}-${atEdge ? (button === "up" ? "down" : "up") : button}`);
      }
    });
  }

  function remove(tag: ProfileTag) {
    if (pending) return;
    startTransition(async () => {
      const result = apply(
        await attempt(removeProfileTag(profileId, tag.id)),
        `Removed “${tag.label}”.`,
      );
      setConfirmingId(null);
      setFocusTarget(result.status === "ok" ? "tags-heading" : `tag-${tag.id}-remove`);
    });
  }

  const full = tags.length >= PROFILE_TAG_LIMIT;

  return (
    <section aria-labelledby="tags-heading" className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <h2 id="tags-heading" tabIndex={-1} className="text-h3 text-foreground outline-none">
            Tags{" "}
            <span className="text-subtle font-sans text-sm font-normal">
              {tags.length} of {PROFILE_TAG_LIMIT}
            </span>
          </h2>
          <p className="text-muted text-sm">
            Shown on {profileName}&apos;s profile next to the listener title, in this order.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div
            className="border-border bg-ink-950 flex min-h-12 items-center rounded-sm border px-4 py-3"
            aria-label="Preview"
            role="group"
          >
            {tags.length > 0 ? (
              <ProfileTagList tags={tags} />
            ) : (
              <p className="text-subtle text-sm">No tags yet.</p>
            )}
          </div>

          {notice && (
            <FormAlert tone={notice.tone} key={notice.text}>
              {notice.text}
            </FormAlert>
          )}

          {tags.length > 0 && (
            <ol
              aria-label="Tags in order"
              className="divide-border border-border divide-y rounded-sm border"
            >
              {tags.map((tag, index) => (
                <li key={tag.id} className="flex flex-col gap-3 px-4 py-3">
                  {editingId === tag.id ? (
                    <TagForm
                      idPrefix={`edit-${tag.id}`}
                      title={`Edit “${tag.label}”`}
                      initialLabel={tag.label}
                      initialStyle={tag.style}
                      otherTags={tags}
                      exceptId={tag.id}
                      submitText="Save tag"
                      pending={pending}
                      onCancel={() => {
                        setEditingId(null);
                        setFocusTarget(`tag-${tag.id}-edit`);
                      }}
                      onSubmit={(label, style) =>
                        new Promise((resolve) =>
                          startTransition(async () => {
                            const result = apply(
                              await attempt(updateProfileTag(profileId, tag.id, label, style)),
                              `Saved “${label}”.`,
                            );
                            if (result.status === "ok" || !result.field) {
                              setEditingId(null);
                              setFocusTarget(`tag-${tag.id}-edit`);
                            }
                            resolve(result);
                          }),
                        )
                      }
                    />
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-subtle w-5 text-sm tabular-nums" aria-hidden="true">
                        {index + 1}.
                      </span>
                      <span className="min-w-0 flex-1">
                        <ProfileTagPill label={tag.label} style={tag.style} />
                        <span className="text-subtle ml-2 text-xs">
                          {PROFILE_TAG_STYLE_LABELS[tag.style]}
                        </span>
                      </span>
                      {confirmingId === tag.id ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-foreground text-sm">Remove this tag?</span>
                          <Button
                            id={`tag-${tag.id}-confirm`}
                            variant="danger"
                            size="sm"
                            aria-disabled={pending}
                            className={disabledLook}
                            onClick={() => remove(tag)}
                          >
                            {pending ? "Removing…" : "Remove"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setConfirmingId(null);
                              setFocusTarget(`tag-${tag.id}-remove`);
                            }}
                          >
                            Keep
                          </Button>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Button
                            id={`tag-${tag.id}-up`}
                            variant="ghost"
                            size="sm"
                            className={disabledLook}
                            aria-label={`Move “${tag.label}” up`}
                            aria-disabled={pending || index === 0}
                            onClick={() => index > 0 && move(tag, -1)}
                          >
                            <ArrowUpIcon className="size-4 shrink-0" />
                          </Button>
                          <Button
                            id={`tag-${tag.id}-down`}
                            variant="ghost"
                            size="sm"
                            className={disabledLook}
                            aria-label={`Move “${tag.label}” down`}
                            aria-disabled={pending || index === tags.length - 1}
                            onClick={() => index < tags.length - 1 && move(tag, 1)}
                          >
                            <ArrowDownIcon className="size-4 shrink-0" />
                          </Button>
                          <Button
                            id={`tag-${tag.id}-edit`}
                            variant="ghost"
                            size="sm"
                            className={disabledLook}
                            aria-label={`Edit “${tag.label}”`}
                            aria-disabled={pending}
                            onClick={() => {
                              if (pending) return;
                              setConfirmingId(null);
                              setNotice(null);
                              setEditingId(tag.id);
                              setFocusTarget(`edit-${tag.id}-label`);
                            }}
                          >
                            <EditIcon className="size-4" />
                            Edit
                          </Button>
                          <Button
                            id={`tag-${tag.id}-remove`}
                            variant="ghost"
                            size="sm"
                            className={disabledLook}
                            aria-label={`Remove “${tag.label}”`}
                            aria-disabled={pending}
                            onClick={() => {
                              if (pending) return;
                              setEditingId(null);
                              setConfirmingId(tag.id);
                              setFocusTarget(`tag-${tag.id}-confirm`);
                            }}
                          >
                            <TrashIcon className="size-4" />
                            Remove
                          </Button>
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-h3 text-foreground">Add a tag</h2>
        </CardHeader>
        <CardContent>
          {full ? (
            <p className="text-muted text-sm">
              This profile has {PROFILE_TAG_LIMIT} tags, the most it can have. Remove one to add
              another.
            </p>
          ) : (
            <TagForm
              idPrefix="new-tag"
              initialLabel=""
              initialStyle="gold"
              otherTags={tags}
              submitText="Add tag"
              resetOnSuccess
              pending={pending}
              onSubmit={(label, style) =>
                new Promise((resolve) =>
                  startTransition(async () => {
                    resolve(
                      apply(
                        await attempt(addProfileTag(profileId, label, style)),
                        `Added “${label}”.`,
                      ),
                    );
                  }),
                )
              }
            />
          )}
        </CardContent>
      </Card>
    </section>
  );
}

/** Label + style + live preview, used to add a tag and to edit one. */
function TagForm({
  idPrefix,
  title,
  initialLabel,
  initialStyle,
  otherTags,
  exceptId,
  submitText,
  resetOnSuccess,
  pending,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  /** Accessible name of the form (the edit form sits inside the list). */
  title?: string;
  initialLabel: string;
  initialStyle: ProfileTagStyle;
  otherTags: ProfileTag[];
  exceptId?: number;
  submitText: string;
  resetOnSuccess?: boolean;
  pending: boolean;
  onSubmit: (label: string, style: ProfileTagStyle) => Promise<TagActionResult>;
  onCancel?: () => void;
}) {
  const [label, setLabel] = useState(initialLabel);
  const [style, setStyle] = useState<ProfileTagStyle>(initialStyle);
  const [error, setError] = useState<string | null>(null);
  const styleName = useId();

  const normalized = normalizeProfileTagLabel(label);
  const length = profileTagLabelLength(normalized);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const problem =
      profileTagLabelError(normalized) ??
      (hasProfileTagLabel(otherTags, normalized, exceptId)
        ? `This profile already has a tag called “${normalized}”.`
        : null);
    if (problem) {
      setError(problem);
      document.getElementById(`${idPrefix}-label`)?.focus();
      return;
    }
    setError(null);
    const result = await onSubmit(normalized, style);
    if (result.status === "error" && result.field === "label") {
      setError(result.message);
      document.getElementById(`${idPrefix}-label`)?.focus();
    } else if (result.status === "ok" && resetOnSuccess) {
      setLabel("");
      setStyle("gold");
      document.getElementById(`${idPrefix}-label`)?.focus();
    }
  }

  return (
    <form onSubmit={submit} aria-label={title} className="flex flex-col gap-4" noValidate>
      <Input
        id={`${idPrefix}-label`}
        label="Text"
        value={label}
        onChange={(event) => {
          setLabel(event.target.value);
          setError(null);
        }}
        hint={`Up to ${PROFILE_TAG_LABEL_MAX} characters, shown exactly as you type it. ${length} / ${PROFILE_TAG_LABEL_MAX}`}
        error={error ?? undefined}
        autoComplete="off"
        spellCheck={false}
        maxLength={PROFILE_TAG_LABEL_MAX * 2}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="text-foreground mb-2 text-sm font-medium">Style</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {PROFILE_TAG_STYLES.map((option) => {
            const id = `${idPrefix}-style-${option}`;
            return (
              <label
                key={option}
                htmlFor={id}
                className={cn(
                  "group relative flex cursor-pointer flex-col items-start gap-2 rounded-sm border p-3 transition-colors",
                  "border-border-strong bg-ink-950 hover:border-bone-400",
                  "has-checked:border-gold-400 has-checked:bg-surface-raised",
                  "has-focus-visible:shadow-glow-gold",
                )}
              >
                <input
                  type="radio"
                  id={id}
                  name={styleName}
                  value={option}
                  checked={style === option}
                  onChange={() => setStyle(option)}
                  className="sr-only"
                />
                <span className="text-foreground flex w-full items-center justify-between gap-2 text-xs font-medium">
                  {PROFILE_TAG_STYLE_LABELS[option]}
                  <CheckIcon
                    aria-hidden="true"
                    className="text-gold-300 invisible size-3.5 group-has-checked:visible"
                  />
                </span>
                <ProfileTagPill label="Aa" style={option} size="sm" />
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-subtle text-xs" id={`${idPrefix}-preview-label`}>
          Preview
        </span>
        <div aria-labelledby={`${idPrefix}-preview-label`} role="group">
          <ProfileTagPill
            label={normalized || "Your text"}
            style={style}
            className={cn(!normalized && "opacity-60")}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" aria-disabled={pending} className={disabledLook}>
          {pending ? "Saving…" : submitText}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
