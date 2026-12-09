"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { updateAnnouncement } from "@/app/dev/site-actions";
import { AlertIcon } from "@/components/icons";
import { Button, Textarea } from "@/components/ui";
import {
  ANNOUNCEMENT_MAX,
  announcementError,
  normalizeAnnouncement,
} from "@/lib/dev/site-switches";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

/**
 * The announcement banner (#36): on/off + text, with a preview of how it looks under the header.
 * Same rules as `dev_update_announcement`. Submits via `onSubmit` (no form reset, see #32).
 */
export function DevAnnouncementForm({ enabled, text }: { enabled: boolean; text: string }) {
  const id = useId();
  const [show, setShow] = useState(enabled);
  const [draft, setDraft] = useState(text);
  const [error, setError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const { pending, result, setResult, run } = useDevAction();

  const normalized = normalizeAnnouncement(draft);
  const length = [...normalized].length;
  const changed = show !== enabled || normalized !== normalizeAnnouncement(text);
  const fieldError = error ?? (result?.status === "error" && result.field ? result.message : null);

  // Focus after the error is on screen (see the #35 note on focus after transitions).
  useEffect(() => {
    if (focusRequest > 0) textRef.current?.focus();
  }, [focusRequest]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !changed) return;
    const invalid = announcementError(show, normalized);
    if (invalid) {
      setError(invalid);
      setFocusRequest((n) => n + 1);
      return;
    }
    run(
      () => updateAnnouncement(show, normalized),
      () => setError(null),
    );
  }

  function edited() {
    setError(null);
    if (result) setResult(null);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Announcement banner"
      className="flex flex-col gap-5"
    >
      <label className="text-foreground flex cursor-pointer items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={show}
          onChange={(event) => {
            setShow(event.target.checked);
            edited();
          }}
          className="accent-gold-500 size-4 cursor-pointer"
        />
        Show the banner on every page
      </label>
      <Textarea
        ref={textRef}
        id={`${id}-text`}
        label="Text"
        hint={`${length} / ${ANNOUNCEMENT_MAX} characters. One line; line breaks become spaces.`}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          edited();
        }}
        error={fieldError ?? undefined}
        rows={3}
        maxLength={ANNOUNCEMENT_MAX * 2}
      />
      <div className="flex flex-col gap-2">
        <p className="text-subtle text-xs font-semibold tracking-wider uppercase">Preview</p>
        {normalized ? (
          <div className="border-gold-800 bg-gold-900 text-gold-200 flex items-start gap-3 rounded-xs border px-4 py-3 text-sm">
            <AlertIcon className="text-gold-400 mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{normalized}</p>
          </div>
        ) : (
          <p className="text-muted text-sm">Write some text to see the banner.</p>
        )}
        {!show && normalized && (
          <p className="text-subtle text-xs">
            Hidden: visitors won&apos;t see this until you switch it on.
          </p>
        )}
      </div>
      {result && !(result.status === "error" && result.field) && <DevResult result={result} />}
      <div>
        <Button type="submit" aria-disabled={pending || !changed} className={disabledLook}>
          {pending ? "Saving…" : "Save banner"}
        </Button>
      </div>
    </form>
  );
}
