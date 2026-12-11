"use client";

import Link from "@/components/link";
import { useActionState, useRef, type FocusEvent } from "react";

import {
  checkEmail,
  checkUsername,
  signUp,
  type SignUpField,
  type SignUpState,
} from "@/app/auth/actions";
import { Input } from "@/components/ui";
import {
  EMAIL_TAKEN,
  PASSWORD_HINT,
  USERNAME_HINT,
  validateEmail,
  validateNewPassword,
  validateUsername,
} from "@/lib/auth/validation";

import { CheckEmail } from "./check-email";
import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";
import { useFormErrors } from "./use-form-errors";

const INITIAL: SignUpState = { status: "idle" };

/** Sign-up form (#15): username, email, password (twice). Swaps to "check your email" on success. */
export function SignUpForm() {
  const [state, action] = useActionState(signUp, INITIAL);
  const { formRef, errorFor, markEdited, setLocalError } = useFormErrors<SignUpField>(state);
  const passwordRef = useRef<HTMLInputElement>(null);
  const usernameCheck = useRef(0);
  const emailCheck = useRef(0);

  if (state.status === "success" && state.email) {
    return <CheckEmail email={state.email} />;
  }

  async function onUsernameBlur(event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const value = input.value.trim();
    if (!value) return;
    const formatError = validateUsername(value);
    if (formatError) return setLocalError("username", formatError);

    // Availability comes from the server; ignore answers for a value that has changed since.
    const run = ++usernameCheck.current;
    const error = await checkUsername(value).catch(() => null);
    if (run === usernameCheck.current && input.value.trim() === value) {
      setLocalError("username", error);
    }
  }

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <Input
        id="username"
        name="username"
        label="Username"
        hint={USERNAME_HINT}
        error={errorFor("username")}
        defaultValue={state.values?.username}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        required
        onChange={() => {
          usernameCheck.current++;
          markEdited("username");
        }}
        onBlur={onUsernameBlur}
      />
      <Input
        id="email"
        name="email"
        type="email"
        label="Email"
        error={errorFor("email")}
        defaultValue={state.values?.email}
        autoComplete="email"
        required
        onChange={() => {
          emailCheck.current++;
          markEdited("email");
        }}
        onBlur={async (event) => {
          const input = event.currentTarget;
          const value = input.value.trim();
          if (!value) return;
          const formatError = validateEmail(value);
          if (formatError) return setLocalError("email", formatError);
          // Taken or not comes from the server; ignore answers for a value that changed since.
          const run = ++emailCheck.current;
          const error = await checkEmail(value).catch(() => null);
          if (run === emailCheck.current && input.value.trim() === value) {
            setLocalError("email", error);
          }
        }}
      />
      {errorFor("email") === EMAIL_TAKEN && (
        <p className="text-muted -mt-3 text-xs">
          Is it yours?{" "}
          <Link
            href="/login"
            className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
          >
            Log in
          </Link>{" "}
          or{" "}
          <Link
            href="/forgot-password"
            className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
          >
            reset your password
          </Link>
          .
        </p>
      )}
      <PasswordInput
        ref={passwordRef}
        id="password"
        name="password"
        label="Password"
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
        label="Repeat password"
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

      <SubmitButton size="lg" className="w-full" pendingLabel="Creating account…">
        Create account
      </SubmitButton>

      <p className="text-subtle text-center text-xs">
        Your username, nickname, bio and pictures are public. Read what we store and how to delete
        it in our{" "}
        <Link
          href="/privacy"
          className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
        >
          privacy policy
        </Link>
        .
      </p>

      <p className="text-muted text-center text-sm">
        Already have an account?{" "}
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
