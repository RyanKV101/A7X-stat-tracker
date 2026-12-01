"use client";

import { useActionState, useRef, useState, type FocusEvent } from "react";

import { checkNewUsername, updateUsername, type UsernameState } from "@/app/profile/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { useFormErrors } from "@/components/auth/use-form-errors";
import { Card, CardContent, CardHeader, Input } from "@/components/ui";
import { USERNAME_HINT, USERNAME_MAX, validateUsername } from "@/lib/auth/validation";

/**
 * Change the username (#17), e.g. for accounts that got a `fan_<hex>` name. Same rules and
 * availability check as sign-up, except the user's own current username counts as free.
 */
export function ProfileUsernameForm({ username }: { username: string }) {
  const [state, action] = useActionState<UsernameState, FormData>(updateUsername, {
    status: "idle",
  });
  const { formRef, errorFor, markEdited, setLocalError } = useFormErrors<"username">(state);
  const [value, setValue] = useState(username);
  const [saved, setSaved] = useState(username);
  const [lastState, setLastState] = useState(state);
  const usernameCheck = useRef(0);

  // After saving, show the username as stored.
  if (state !== lastState) {
    setLastState(state);
    if (state.status === "success" && state.values?.username) {
      setValue(state.values.username);
      setSaved(state.values.username);
    }
  }

  const unchanged = value.trim() === saved;

  async function onBlur(event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const next = input.value.trim();
    if (!next || next === saved) return;
    const formatError = validateUsername(next);
    if (formatError) return setLocalError("username", formatError);

    // Availability comes from the server; ignore answers for a value that has changed since.
    const run = ++usernameCheck.current;
    const error = await checkNewUsername(next).catch(() => null);
    if (run === usernameCheck.current && input.value.trim() === next) {
      setLocalError("username", error);
    }
  }

  return (
    <section aria-labelledby="profile-username-heading">
      <Card>
        <CardHeader>
          <h2 id="profile-username-heading" className="text-h3 text-foreground">
            Username
          </h2>
          <p className="text-muted text-sm">
            Your unique name on the site, shown as @{saved}. You log in with your email, so changing
            it doesn&apos;t change how you log in.
          </p>
        </CardHeader>
        <CardContent>
          <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
            <Input
              id="username"
              name="username"
              label="Username"
              hint={USERNAME_HINT}
              error={errorFor("username")}
              value={value}
              onChange={(event) => {
                setValue(event.currentTarget.value);
                usernameCheck.current++;
                markEdited("username");
              }}
              onBlur={onBlur}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={USERNAME_MAX}
              required
            />

            {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}
            {state.status === "success" && unchanged && state.message && (
              <FormAlert tone="success">{state.message}</FormAlert>
            )}

            <div>
              <SubmitButton pendingLabel="Saving…">Save username</SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
