import type { ReactNode } from "react";

import { AlertIcon, CheckIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

/** Message box above a form's button: an error or a confirmation (#15). */
export function FormAlert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "success" | "info";
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-sm border px-4 py-3 text-sm",
        tone === "error" && "border-crimson-700 bg-crimson-900 text-crimson-300",
        tone === "success" && "border-gold-700 bg-gold-900/60 text-gold-200",
        tone === "info" && "border-border-strong bg-surface-raised text-muted",
        className,
      )}
    >
      {tone === "error" ? (
        <AlertIcon className="mt-0.5 size-4 shrink-0" />
      ) : (
        <CheckIcon className="mt-0.5 size-4 shrink-0" />
      )}
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}
