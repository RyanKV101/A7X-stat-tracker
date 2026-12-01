"use client";

import { useActionState, useState } from "react";

import {
  updateProfileDetails,
  type ProfileDetailsField,
  type ProfileDetailsState,
} from "@/app/profile/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { useFormErrors } from "@/components/auth/use-form-errors";
import { Card, CardContent, CardHeader, Input, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  BIO_MAX,
  charCount,
  NICKNAME_MAX,
  normalizeBio,
  normalizeNickname,
  validateBio,
  validateNickname,
} from "@/lib/profile/validation";

/** "12 / 40", gold-ish when close, crimson when over. Visual only; errors are announced. */
function Counter({ value, max }: { value: string; max: number }) {
  const count = charCount(value);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "text-xs tabular-nums",
        count > max ? "text-danger" : count > max * 0.9 ? "text-gold-300" : "text-subtle",
      )}
    >
      {count} / {max}
    </span>
  );
}

/** Nickname + bio (#16). Both optional; empty fields are saved as "no nickname/bio". */
export function ProfileDetailsForm({
  nickname,
  bio,
}: {
  nickname: string | null;
  bio: string | null;
}) {
  const [state, action] = useActionState<ProfileDetailsState, FormData>(updateProfileDetails, {
    status: "idle",
  });
  const { formRef, errorFor, markEdited, setLocalError } =
    useFormErrors<ProfileDetailsField>(state);
  const [values, setValues] = useState({ nickname: nickname ?? "", bio: bio ?? "" });
  const [lastState, setLastState] = useState(state);
  const [dirty, setDirty] = useState(false);

  // After saving, show the cleaned-up values the server stored.
  if (state !== lastState) {
    setLastState(state);
    if (state.status === "success" && state.values) {
      setValues({ nickname: state.values.nickname ?? "", bio: state.values.bio ?? "" });
      setDirty(false);
    }
  }

  function onChange(field: ProfileDetailsField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setDirty(true);
    markEdited(field);
  }

  return (
    <section aria-labelledby="profile-details-heading">
      <Card>
        <CardHeader>
          <h2 id="profile-details-heading" className="text-h3 text-foreground">
            About you
          </h2>
          <p className="text-muted text-sm">
            Both are optional and visible to everyone who opens your profile.
          </p>
        </CardHeader>
        <CardContent>
          <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <Input
                id="nickname"
                name="nickname"
                label="Nickname"
                hint={`Shown instead of your username. Max ${NICKNAME_MAX} characters.`}
                error={errorFor("nickname")}
                value={values.nickname}
                onChange={(event) => onChange("nickname", event.currentTarget.value)}
                onBlur={(event) =>
                  setLocalError(
                    "nickname",
                    validateNickname(normalizeNickname(event.currentTarget.value)),
                  )
                }
                autoComplete="nickname"
              />
              <div className="flex justify-end">
                <Counter value={normalizeNickname(values.nickname)} max={NICKNAME_MAX} />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <Textarea
                id="bio"
                name="bio"
                label="Bio"
                hint={`A few words about you as a fan. Max ${BIO_MAX} characters.`}
                error={errorFor("bio")}
                value={values.bio}
                onChange={(event) => onChange("bio", event.currentTarget.value)}
                onBlur={(event) =>
                  setLocalError("bio", validateBio(normalizeBio(event.currentTarget.value)))
                }
                rows={4}
              />
              <div className="flex justify-end">
                <Counter value={normalizeBio(values.bio)} max={BIO_MAX} />
              </div>
            </div>

            {state.status === "error" && state.message && <FormAlert>{state.message}</FormAlert>}
            {state.status === "success" && !dirty && state.message && (
              <FormAlert tone="success">{state.message}</FormAlert>
            )}

            <div>
              <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
