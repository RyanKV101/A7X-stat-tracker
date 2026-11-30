"use client";

import { useState, type ComponentPropsWithRef } from "react";

import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { controlClasses, describedBy, Field } from "@/components/ui/field";
import { cn } from "@/lib/cn";

type PasswordInputProps = Omit<ComponentPropsWithRef<"input">, "type"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

/** Password field with a show/hide toggle (#15). */
export function PasswordInput({ id, label, hint, error, className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          autoCapitalize="none"
          spellCheck={false}
          className={cn(controlClasses, "pr-11")}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-pressed={visible}
          aria-controls={id}
          className="text-subtle hover:text-foreground focus-visible:text-foreground absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-sm focus-visible:outline-none"
        >
          {visible ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
          <span className="sr-only">{visible ? "Hide password" : "Show password"}</span>
        </button>
      </div>
    </Field>
  );
}
