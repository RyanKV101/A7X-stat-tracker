"use client";

import { useEffect, useRef, useState } from "react";

import type { FormState } from "@/lib/auth/form-state";

/**
 * Field errors for an account form (#15): the server's errors from the last submit, plus checks
 * the form runs itself (on blur). A server error disappears as soon as that field is edited, and
 * after a failed submit focus moves to the first invalid field.
 */
export function useFormErrors<Field extends string>(state: FormState<Field>) {
  const formRef = useRef<HTMLFormElement>(null);
  const [lastState, setLastState] = useState(state);
  const [edited, setEdited] = useState<ReadonlySet<Field>>(new Set());
  const [local, setLocal] = useState<Partial<Record<Field, string | null>>>({});

  // A new submit result: show all of its errors again and drop the local ones.
  if (state !== lastState) {
    setLastState(state);
    setEdited(new Set());
    setLocal({});
  }

  useEffect(() => {
    if (state.status !== "error") return;
    const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    invalid?.focus();
  }, [state]);

  function errorFor(field: Field): string | undefined {
    if (local[field]) return local[field] ?? undefined;
    if (edited.has(field)) return undefined;
    return state.fieldErrors?.[field];
  }

  /** Call from onChange: hides the server's (now outdated) error for this field. */
  function markEdited(field: Field) {
    if (!edited.has(field)) setEdited(new Set(edited).add(field));
    if (local[field]) setLocal({ ...local, [field]: null });
  }

  /** Call from onBlur with the result of a check (null = fine). */
  function setLocalError(field: Field, message: string | null) {
    setLocal((current) => ({ ...current, [field]: message }));
  }

  return { formRef, errorFor, markEdited, setLocalError };
}
