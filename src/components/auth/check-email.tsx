"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { MailIcon } from "@/components/icons";

import { ResendVerification } from "./resend-verification";

/** Shown after signing up (#15): where the verification email went and what to do next. */
export function CheckEmail({ email }: { email: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The form was replaced; move focus so screen readers announce the new content.
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="border-gold-700 bg-gold-900 text-gold-300 flex size-14 items-center justify-center rounded-full border">
        <MailIcon className="size-6" />
      </div>
      <h2 ref={headingRef} tabIndex={-1} className="text-h3 text-foreground focus:outline-none">
        Check your email
      </h2>
      <div className="divider-ornament w-24" />
      <p className="text-muted text-sm">
        We sent a verification link to <strong className="text-foreground">{email}</strong>. Click
        it to activate your account and log in. The link works for 24 hours.
      </p>
      <p className="text-subtle text-xs">
        Already have an account with this email?{" "}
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
      <ResendVerification email={email} />
    </div>
  );
}
