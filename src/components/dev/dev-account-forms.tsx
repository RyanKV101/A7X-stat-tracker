"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { deleteUserAccount, suspendUser } from "@/app/dev/user-actions";
import { CheckIcon } from "@/components/icons";
import { Button, Input, Modal, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  normalizeSuspensionReason,
  SUSPENSION_LENGTHS,
  SUSPENSION_REASON_MAX,
  suspensionReasonError,
  type SuspensionLength,
} from "@/lib/dev/moderation";
import { charCount } from "@/lib/profile/validation";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

/**
 * "Suspend" (#34): a dialog with how long (1 / 7 / 30 days or until lifted) and a required reason.
 * Submits via `onSubmit` (no `<form action>`, it would reset the fields, see #32).
 */
export function DevSuspendForm({ userId, name }: { userId: string; name: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [length, setLength] = useState<SuspensionLength>("7d");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const { pending, result, setResult, run } = useDevAction();
  const reasonId = `${id}-reason`;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const problem = suspensionReasonError(normalizeSuspensionReason(reason));
    if (problem) {
      setReasonError(problem);
      document.getElementById(reasonId)?.focus();
      return;
    }
    run(
      () => suspendUser(userId, length, reason),
      () => setOpen(false),
    );
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="danger"
        size="sm"
        onClick={() => {
          setResult(null);
          setOpen(true);
        }}
      >
        Suspend…
      </Button>
      {!open && <DevResult result={result} className="w-full" />}
      <Modal
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title={`Suspend ${name}?`}
        description="They're logged out everywhere, can't log in, and their profile is hidden from everyone but the team until the suspension ends."
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-5" aria-label="Suspend">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-foreground mb-2 text-sm font-medium">How long</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SUSPENSION_LENGTHS.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    "group relative flex cursor-pointer items-center justify-between gap-2 rounded-sm border px-3 py-2 text-sm transition-colors",
                    "border-border-strong bg-ink-950 text-foreground hover:border-bone-400",
                    "has-checked:border-gold-400 has-checked:bg-surface-raised",
                    "has-focus-visible:shadow-glow-gold",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-length`}
                    value={option.value}
                    checked={length === option.value}
                    onChange={() => setLength(option.value)}
                    className="sr-only"
                  />
                  {option.label}
                  <CheckIcon
                    aria-hidden="true"
                    className="text-gold-300 invisible size-3.5 group-has-checked:visible"
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <Textarea
            id={reasonId}
            label="Reason"
            hint={`Only the team sees this. ${charCount(normalizeSuspensionReason(reason))} / ${SUSPENSION_REASON_MAX}`}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(null);
            }}
            error={
              reasonError ??
              (result?.status === "error" && result.field === "reason" ? result.message : undefined)
            }
            rows={3}
            maxLength={SUSPENSION_REASON_MAX * 2}
          />
          {result?.status === "error" && result.field !== "reason" && <DevResult result={result} />}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={() => setOpen(false)} aria-disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" aria-disabled={pending} className={disabledLook}>
              {pending ? "Suspending…" : "Suspend"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/**
 * "Delete account" (#34): a dialog where the dev types the username to confirm. After the delete
 * the user page no longer exists, so it goes back to the search with a notice.
 */
export function DevDeleteAccount({
  userId,
  username,
  name,
}: {
  userId: string;
  username: string;
  name: string;
}) {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const { pending, result, setResult, run } = useDevAction();
  const confirmId = `${id}-confirm`;
  const matches = typed.trim().toLowerCase() === username.toLowerCase();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!matches) {
      setResult({
        status: "error",
        field: "confirm",
        message: "Type their username exactly to confirm.",
      });
      document.getElementById(confirmId)?.focus();
      return;
    }
    run(
      () => deleteUserAccount(userId, typed),
      () => router.push(`/dev?deleted=${encodeURIComponent(username)}`),
    );
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="danger"
        size="sm"
        onClick={() => {
          setResult(null);
          setTyped("");
          setOpen(true);
        }}
      >
        Delete account…
      </Button>
      <Modal
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title={`Delete ${name}'s account?`}
        description="Deletes the account, profile, pictures, listening data, quiz answers, follows and tags for good. This can't be undone."
      >
        <form
          onSubmit={submit}
          noValidate
          className="flex flex-col gap-5"
          aria-label="Delete account"
        >
          <Input
            id={confirmId}
            label={`Type ${username} to confirm`}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              if (result) setResult(null);
            }}
            error={
              result?.status === "error" && result.field === "confirm" ? result.message : undefined
            }
            autoComplete="off"
            spellCheck={false}
          />
          {result?.status === "error" && result.field !== "confirm" && (
            <DevResult result={result} />
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={() => setOpen(false)} aria-disabled={pending}>
              Keep account
            </Button>
            <Button type="submit" variant="danger" aria-disabled={pending} className={disabledLook}>
              {pending ? "Deleting…" : "Delete for good"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
