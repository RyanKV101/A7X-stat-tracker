"use client";

import { useActionState } from "react";

import { changeEmail, type ChangeEmailField, type ChangeEmailState } from "@/app/account/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { useFormErrors } from "@/components/auth/use-form-errors";
import { Card, CardContent, CardHeader, Input } from "@/components/ui";
import { validateEmail } from "@/lib/auth/validation";

const INITIAL: ChangeEmailState = { status: "idle" };

/**
 * Change the email address (#18). Needs the current password; the new address only takes over
 * after the confirmation link is clicked, so until then the user logs in with the current one.
 */
export function EmailForm({ email, newEmail }: { email: string; newEmail: string | null }) {
  const [state, action] = useActionState(changeEmail, INITIAL);
  const { formRef, errorFor, markEdited, setLocalError } = useFormErrors<ChangeEmailField>(state);
  const pending = state.pendingEmail ?? newEmail;

  return (
    <section aria-labelledby="account-email-heading">
      <Card>
        <CardHeader>
          <h2 id="account-email-heading" className="text-h3 text-foreground">
            Email address
          </h2>
          <p className="text-muted text-sm">
            You log in with <span className="text-foreground break-all">{email}</span>. We also send
            password reset links there.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {pending && (
            <FormAlert tone={state.status === "success" ? "success" : "info"}>
              <p>
                We sent a confirmation link to{" "}
                <strong className="text-foreground break-all">{pending}</strong>. Your email address
                changes once you click it. Got an email at your current address too? Then click that
                link as well.
              </p>
              <p>
                Until then you keep logging in with {email}. No email? Check your spam folder or
                send the change again.
              </p>
            </FormAlert>
          )}

          <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
            <Input
              id="new-email"
              name="email"
              type="email"
              label="New email address"
              error={errorFor("email")}
              defaultValue={state.values?.email}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              onChange={() => markEdited("email")}
              onBlur={(event) => {
                const value = event.currentTarget.value.trim();
                if (value) setLocalError("email", validateEmail(value.toLowerCase()));
              }}
            />
            <PasswordInput
              id="email-current-password"
              name="currentPassword"
              label="Current password"
              hint="To make sure it's really you."
              error={errorFor("currentPassword")}
              autoComplete="current-password"
              required
              onChange={() => markEdited("currentPassword")}
            />

            {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}

            <div>
              <SubmitButton pendingLabel="Sending…">Change email</SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
