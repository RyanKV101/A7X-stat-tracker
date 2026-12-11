"use client";

import Link from "@/components/link";
import { useActionState, useRef } from "react";

import {
  changePassword,
  type ChangePasswordField,
  type ChangePasswordState,
} from "@/app/account/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { useFormErrors } from "@/components/auth/use-form-errors";
import { Card, CardContent, CardHeader } from "@/components/ui";
import { PASSWORD_HINT, validateNewPassword } from "@/lib/auth/validation";

const INITIAL: ChangePasswordState = { status: "idle" };

/** Change the password (#18): current password + new password twice. */
export function PasswordForm() {
  const [state, action] = useActionState(changePassword, INITIAL);
  const { formRef, errorFor, markEdited, setLocalError } =
    useFormErrors<ChangePasswordField>(state);
  const passwordRef = useRef<HTMLInputElement>(null);

  return (
    <section aria-labelledby="account-password-heading">
      <Card>
        <CardHeader>
          <h2 id="account-password-heading" className="text-h3 text-foreground">
            Password
          </h2>
          <p className="text-muted text-sm">
            Forgot your current password? Log out and use{" "}
            <Link href="/forgot-password" className="text-gold-300 hover:text-gold-200 underline">
              Forgot password
            </Link>{" "}
            on the login page.
          </p>
        </CardHeader>
        <CardContent>
          <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
            <PasswordInput
              id="current-password"
              name="currentPassword"
              label="Current password"
              error={errorFor("currentPassword")}
              autoComplete="current-password"
              required
              onChange={() => markEdited("currentPassword")}
            />
            <PasswordInput
              ref={passwordRef}
              id="new-password"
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
              id="confirm-new-password"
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
            {state.status === "success" && state.message && (
              <FormAlert tone="success">{state.message}</FormAlert>
            )}

            <div>
              <SubmitButton pendingLabel="Saving…">Change password</SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
