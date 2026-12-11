"use client";

import Link from "@/components/link";
import { useActionState, useEffect, useId, useRef } from "react";

import { type ConnectListenBrainzState, connectListenBrainz } from "@/app/stats/actions";
import { SubmitButton } from "@/components/auth/submit-button";
import { Input } from "@/components/ui";

const IDLE: ConnectListenBrainzState = { status: "idle" };

/**
 * Paste-your-token form (#22). The token is checked with ListenBrainz on the server; on success
 * the action revalidates /stats and Settings > Listening data, which then show "Your ListenBrainz" and start the import.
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
      <p className="text-subtle text-xs">
        We only read your Avenged Sevenfold listens. See our{" "}
        <Link
          href="/privacy#what"
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          privacy policy
        </Link>{" "}
        for what we keep and how to remove it.
      </p>
    </form>
  );
}
