/** Result of an account form's server action, fed back into the form by `useActionState` (#15). */
export type FormState<Field extends string> = {
  status: "idle" | "error" | "success";
  /** Message for the whole form (shown above the button). */
  message?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  /** Submitted values to put back in the form after an error (never passwords). */
  values?: Partial<Record<Field, string>>;
};

export const IDLE = { status: "idle" } as const;
