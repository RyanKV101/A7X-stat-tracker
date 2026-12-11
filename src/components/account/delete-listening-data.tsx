"use client";

import Link from "@/components/link";
import { useActionState, useState } from "react";

import { deleteListeningData, type DeleteListeningDataState } from "@/app/account/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { TrashIcon } from "@/components/icons";
import { Button, Card, CardContent, CardHeader, Modal } from "@/components/ui";

const INITIAL: DeleteListeningDataState = { status: "idle" };

/**
 * Delete all listening data but keep the account (#28). The button opens a confirmation dialog;
 * after deleting, the dialog closes and the card says it's done. Stats go back to the locked
 * state, and the user can upload or connect again whenever they like.
 */
export function DeleteListeningData() {
  const [open, setOpen] = useState(false);
  const [state, action, isPending] = useActionState(async (): Promise<DeleteListeningDataState> => {
    const result = await deleteListeningData();
    // Close the dialog once the delete went through (errors stay in the dialog).
    if (result.status === "ok") setOpen(false);
    return result;
  }, INITIAL);

  const close = () => {
    if (!isPending) setOpen(false);
  };

  return (
    <section id="listening-data" aria-labelledby="listening-data-heading" className="scroll-mt-24">
      <Card>
        <CardHeader>
          <h2 id="listening-data-heading" className="text-h3 text-foreground">
            Listening data
          </h2>
          <p className="text-muted text-sm">
            Delete everything your stats are built from, but keep your account, profile and quiz
            stats. You can upload or connect again later.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ul className="text-muted list-disc space-y-1 pl-5 text-sm">
            <li>All your plays, from your Spotify uploads and from ListenBrainz</li>
            <li>Your Spotify upload history and your &ldquo;export requested&rdquo; date</li>
            <li>Your ListenBrainz connection and token</li>
          </ul>
          {state.status === "ok" && (
            <FormAlert tone="success">
              <span>
                Your listening data is deleted. Your{" "}
                <Link href="/stats" className="underline underline-offset-4">
                  stats page
                </Link>{" "}
                is locked again until you add new data.
              </span>
            </FormAlert>
          )}
          <div>
            <Button variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog">
              <TrashIcon className="size-4" />
              Delete my listening data
            </Button>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={open}
        onClose={close}
        title="Delete your listening data?"
        description="All your plays, uploads and your ListenBrainz connection are deleted right away and can't be restored. Your account stays."
      >
        <form action={action} className="flex flex-col gap-5">
          <p className="text-muted text-sm">
            Want ListenBrainz to stop holding a token for us too? Reset your user token in your
            ListenBrainz settings afterwards.
          </p>
          {state.status === "error" && <FormAlert>{state.message}</FormAlert>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close} disabled={isPending}>
              Keep my data
            </Button>
            <SubmitButton variant="danger" pendingLabel="Deleting…">
              <TrashIcon className="size-4" />
              Delete listening data
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </section>
  );
}
