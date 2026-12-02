"use client";

import { useActionState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import {
  cancelSpotifyExportRequest,
  type ExportRequestState,
  markSpotifyExportRequested,
} from "@/app/stats/actions";

const IDLE: ExportRequestState = { status: "idle" };

/**
 * "I've requested my export" / "I requested it again" (#19). On success the page re-renders
 * into the waiting state (the action revalidates /stats), so only errors are shown here.
 */
export function RequestExportForm({
  again = false,
  variant = "primary",
}: {
  again?: boolean;
  variant?: "primary" | "outline" | "ghost";
}) {
  const [state, action] = useActionState(markSpotifyExportRequested, IDLE);
  return (
    <form action={action} className="flex flex-col items-start gap-3">
      {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}
      <SubmitButton variant={variant} pendingLabel="Saving…">
        {again ? "I requested it again" : "I've requested my export"}
      </SubmitButton>
    </form>
  );
}

/** "I didn't request it after all": back to the unlock screen. */
export function CancelExportForm() {
  const [state, action] = useActionState(cancelSpotifyExportRequest, IDLE);
  return (
    <form action={action} className="flex flex-col items-start gap-3">
      {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}
      <SubmitButton variant="ghost" pendingLabel="Cancelling…">
        Stop waiting
      </SubmitButton>
    </form>
  );
}
