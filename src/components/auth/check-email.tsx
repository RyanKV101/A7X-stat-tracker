"use client";

import { useEffect, useRef } from "react";

import { MailIcon } from "@/components/icons";

import { ResendVerification } from "./resend-verification";

/**
 * The verification screen (#15): where the email went and a button to send it again. Shown right
 * after signing up, and (since the sign-up fix) when someone logs in with the right email and
 * password of an account that isn't verified yet: that's the only way back to it.
 */
export function CheckEmail({
  email,
  context = "signup",
  onBack,
}: {
  email: string;
  context?: "signup" | "login";
  /** Login only: back to the form. */
  onBack?: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The form was replaced; move focus so screen readers announce the new content.
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-14 items-center justify-center rounded-full border">
        <MailIcon className="size-6" />
      </div>
      <h2 ref={headingRef} tabIndex={-1} className="text-h3 text-foreground focus:outline-none">
        {context === "login" ? "Verify your email first" : "Check your email"}
      </h2>
      <div className="divider-ornament w-24" />
      <p className="text-muted text-sm">
        {context === "login" ? (
          <>
            Your account isn&apos;t verified yet. We sent a link to{" "}
            <strong className="text-foreground">{email}</strong> when you signed up; click it to
            activate your account. Can&apos;t find it, or did it expire? Send a new one below.
          </>
        ) : (
          <>
            We sent a verification link to <strong className="text-foreground">{email}</strong>.
            Click it to activate your account and log in. The link works for 24 hours. To get back
            to this screen later, log in with your email and password.
          </>
        )}
      </p>
      <ResendVerification email={email} />
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="text-gold-300 hover:text-gold-200 cursor-pointer text-sm underline underline-offset-4"
        >
          Back to log in
        </button>
      )}
    </div>
  );
}
