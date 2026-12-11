"use client";

import Link from "@/components/link";
import { useActionState, useState } from "react";

import { logIn, type LogInField, type LogInState } from "@/app/auth/actions";
import { Input } from "@/components/ui";

import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";
import { CheckEmail } from "./check-email";
import { SubmitButton } from "./submit-button";
import { useFormErrors } from "./use-form-errors";

const INITIAL: LogInState = { status: "idle" };

const linkClasses = "text-gold-300 hover:text-gold-200 underline underline-offset-4";

/** Log-in form (#15). `next` = where to go afterwards (already checked by the page). */
export function LogInForm({ next }: { next?: string }) {
  const [state, action] = useActionState(logIn, INITIAL);
  const { formRef, errorFor, markEdited } = useFormErrors<LogInField>(state);
  // The state that led to the verification screen; "Back to log in" hides it until the next try.
  const [dismissed, setDismissed] = useState<LogInState | null>(null);

  if (state.unverifiedEmail && dismissed !== state) {
    return (
      <CheckEmail
        email={state.unverifiedEmail}
        context="login"
        onBack={() => setDismissed(state)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
        {next && <input type="hidden" name="next" value={next} />}
        <Input
          id="email"
          name="email"
          type="email"
          label="Email"
          error={errorFor("email")}
          defaultValue={state.values?.email}
          autoComplete="email"
          required
          onChange={() => markEdited("email")}
        />
        <div className="flex flex-col gap-2">
          <PasswordInput
            id="password"
            name="password"
            label="Password"
            error={errorFor("password")}
            autoComplete="current-password"
            required
            onChange={() => markEdited("password")}
          />
          <Link href="/forgot-password" className={`${linkClasses} self-end text-xs`}>
            Forgot your password?
          </Link>
        </div>

        {state.status === "error" && state.message && !state.unverifiedEmail && (
          <FormAlert>{state.message}</FormAlert>
        )}

        <SubmitButton size="lg" className="w-full" pendingLabel="Logging in…">
          Log in
        </SubmitButton>
      </form>

      <p className="text-muted text-center text-sm">
        New here?{" "}
        <Link href="/signup" className={linkClasses}>
          Create an account
        </Link>
      </p>
    </div>
  );
}
