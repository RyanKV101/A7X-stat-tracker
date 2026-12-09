"use client";

import { useActionState, useState } from "react";

import {
  deleteAccount,
  type DeleteAccountField,
  type DeleteAccountState,
} from "@/app/account/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { useFormErrors } from "@/components/auth/use-form-errors";
import { TrashIcon } from "@/components/icons";
import { Button, Card, CardContent, CardHeader, Input, Modal } from "@/components/ui";

const INITIAL: DeleteAccountState = { status: "idle" };

/**
 * Delete the account (#18). The button only opens a confirmation dialog; deleting needs the
 * username typed again plus the current password. On success the action redirects to
 * `/account/deleted`.
 */
export function DeleteAccount({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, isPending] = useActionState(deleteAccount, INITIAL);
  const { formRef, errorFor, markEdited } = useFormErrors<DeleteAccountField>(state);

  const close = () => {
    if (!isPending) setOpen(false);
  };

  return (
    <section aria-labelledby="account-delete-heading">
      <Card className="border-crimson-700">
        <CardHeader>
          {/* Sits under the "Danger Line" heading on Settings > Security (#37). */}
          <h3 id="account-delete-heading" className="text-h3 text-foreground">
            Delete account
          </h3>
          <p className="text-muted text-sm">
            This removes your account and everything that belongs to it, for good. It can&apos;t be
            undone.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ul className="text-muted list-disc space-y-1 pl-5 text-sm">
            <li>Your profile: username, nickname, bio, profile picture and banner</li>
            <li>Your quiz answers and quiz stats</li>
            <li>Your listening history, uploads and ListenBrainz connection</li>
            <li>Who you follow and who follows you</li>
          </ul>
          <div>
            <Button variant="danger" onClick={() => setOpen(true)} aria-haspopup="dialog">
              <TrashIcon className="size-4" />
              Delete my account
            </Button>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={open}
        onClose={close}
        title="Delete your account?"
        description="Everything listed is deleted right away and can't be restored."
      >
        <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
          <Input
            id="delete-username"
            name="username"
            label={`Type your username (${username}) to confirm`}
            error={errorFor("username")}
            defaultValue={state.values?.username}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            onChange={() => markEdited("username")}
          />
          <PasswordInput
            id="delete-current-password"
            name="currentPassword"
            label="Current password"
            error={errorFor("currentPassword")}
            autoComplete="current-password"
            required
            onChange={() => markEdited("currentPassword")}
          />

          {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close} disabled={isPending}>
              Keep my account
            </Button>
            <SubmitButton variant="danger" pendingLabel="Deleting…">
              <TrashIcon className="size-4" />
              Delete for good
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </section>
  );
}
