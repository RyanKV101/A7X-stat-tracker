"use client";

import { useActionState } from "react";

import { resendVerification, type ResendState } from "@/app/auth/actions";

import { FormAlert } from "./form-alert";
import { SubmitButton } from "./submit-button";

const INITIAL: ResendState = { status: "idle" };

/** "Didn't get the email?" button that sends the verification email again (#15). */
export function ResendVerification({ email }: { email: string }) {
  const [state, action] = useActionState(resendVerification, INITIAL);

  return (
    <form action={action} className="flex w-full flex-col items-center gap-3">
      <input type="hidden" name="email" value={email} />
      {state.status === "sent" && (
        <FormAlert tone="success" className="w-full text-left">
          Sent! Check your inbox (and the spam folder).
        </FormAlert>
      )}
      {state.status === "error" && state.message && (
        <FormAlert className="w-full text-left">{state.message}</FormAlert>
      )}
      <SubmitButton variant="ghost" size="sm" pendingLabel="Sending…">
        Send the email again
      </SubmitButton>
    </form>
  );
}
