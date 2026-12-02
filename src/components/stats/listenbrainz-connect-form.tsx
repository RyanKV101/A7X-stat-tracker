"use client";

import { useActionState, useEffect, useId, useRef } from "react";

import { type ConnectListenBrainzState, connectListenBrainz } from "@/app/stats/actions";
import { SubmitButton } from "@/components/auth/submit-button";
import { Input } from "@/components/ui";

const IDLE: ConnectListenBrainzState = { status: "idle" };

/**
 * Paste-your-token form (#22). The token is checked with ListenBrainz on the server; on success
 * the action revalidates /stats, which then shows "Your ListenBrainz" and starts the import.
 */
export function ListenBrainzConnectForm({
  submitLabel = "Connect ListenBrainz",
}: {
  submitLabel?: string;
}) {
  const [state, action] = useActionState(connectListenBrainz, IDLE);
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.status === "error") inputRef.current?.focus();
  }, [state]);

  return (
    <form action={action} className="flex w-full max-w-md flex-col items-start gap-3">
      <Input
        ref={inputRef}
        id={`${id}-token`}
        name="token"
        label="Your ListenBrainz user token"
        hint="Settings → User token on listenbrainz.org. It stays on our server and is never shown again."
        error={state.status === "error" ? state.message : undefined}
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        required
        className="w-full"
        placeholder="00000000-0000-0000-0000-000000000000"
      />
      <SubmitButton size="sm" pendingLabel="Checking…">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
