import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";
import { controlBaseClasses, describedBy, Field } from "./field";

export type TextareaProps = ComponentPropsWithRef<"textarea"> & {
  id: string;
  label?: string;
  hint?: string;
  error?: string;
};

/** Multi-line text field with the same look and label/hint/error wiring as Input (#16). */
export function Textarea({ id, label, hint, error, className, rows = 4, ...props }: TextareaProps) {
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(controlBaseClasses, "min-h-24 resize-y py-2 leading-relaxed")}
        {...props}
      />
    </Field>
  );
}
