"use client";

import Link from "@/components/link";
import { useActionState } from "react";

import { requestPasswordReset, type ForgotPasswordState } from "@/app/auth/actions";
import { Input } from "@/components/ui";

import { FormAlert } from "./form-alert";
import { SubmitButton } from "./submit-button";
import { useFormErrors } from "./use-form-errors";

const INITIAL: ForgotPasswordState = { status: "idle" };

/** Asks for an email address and sends a password reset link (#15). */
export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, INITIAL);
  const { formRef, errorFor, markEdited } = useFormErrors<"email">(state);

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <Input
        id="email"
        name="email"
        type="email"
        label="Email"
        hint="The address you signed up with."
        error={errorFor("email")}
        defaultValue={state.values?.email ?? state.email}
        autoComplete="email"
        required
        onChange={() => markEdited("email")}
      />

      {state.status === "success" && (
        <FormAlert tone="success">
          If there&apos;s an account for {state.email}, a reset link is on its way. It works for 1
          hour. Didn&apos;t get it? Check your spam folder or send it again.
        </FormAlert>
      )}
      {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}

      <SubmitButton size="lg" className="w-full" pendingLabel="Sending…">
        {state.status === "success" ? "Send again" : "Send reset link"}
      </SubmitButton>

      <p className="text-muted text-center text-sm">
        Remembered it?{" "}
        <Link
          href="/login"
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          Log in
        </Link>
      </p>
    </form>
  );
}
