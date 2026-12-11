"use client";

import Link from "@/components/link";
import { useActionState, useEffect, useRef } from "react";

import {
  updatePassword,
  type ResetPasswordField,
  type ResetPasswordState,
} from "@/app/auth/actions";
import { buttonClasses } from "@/components/ui";
import { PASSWORD_HINT, validateNewPassword } from "@/lib/auth/validation";

import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";
import { useFormErrors } from "./use-form-errors";

const INITIAL: ResetPasswordState = { status: "idle" };

/** Sets a new password after following a reset link (#15). */
export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, INITIAL);
  const { formRef, errorFor, markEdited, setLocalError } = useFormErrors<ResetPasswordField>(state);
  const passwordRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status === "success") doneRef.current?.focus();
  }, [state.status]);

  if (state.status === "success") {
    return (
      <div ref={doneRef} tabIndex={-1} className="flex flex-col gap-5 focus:outline-none">
        <FormAlert tone="success">Your password has been changed. You&apos;re logged in.</FormAlert>
        <Link href="/profile" className={buttonClasses({ size: "lg", className: "w-full" })}>
          Go to my profile
        </Link>
      </div>
    );
  }

  if (state.expired) return <ResetLinkExpired />;

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <PasswordInput
        ref={passwordRef}
        id="password"
        name="password"
        label="New password"
        hint={PASSWORD_HINT}
        error={errorFor("password")}
        autoComplete="new-password"
        required
        onChange={() => markEdited("password")}
        onBlur={(event) => {
          const value = event.currentTarget.value;
          if (value) setLocalError("password", validateNewPassword(value));
        }}
      />
      <PasswordInput
        id="confirmPassword"
        name="confirmPassword"
        label="Repeat new password"
        error={errorFor("confirmPassword")}
        autoComplete="new-password"
        required
        onChange={() => markEdited("confirmPassword")}
        onBlur={(event) => {
          const value = event.currentTarget.value;
          if (value && value !== passwordRef.current?.value) {
            setLocalError("confirmPassword", "The passwords don't match.");
          }
        }}
      />

      {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}

      <SubmitButton size="lg" className="w-full" pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}

/** No (valid) reset session: the link expired, was used already or opened in another browser. */
export function ResetLinkExpired() {
  return (
    <div className="flex flex-col gap-5">
      <FormAlert>
        This reset link has expired or was already used. Request a new one and open it in this
        browser.
      </FormAlert>
      <Link href="/forgot-password" className={buttonClasses({ size: "lg", className: "w-full" })}>
        Request a new link
      </Link>
    </div>
  );
}
