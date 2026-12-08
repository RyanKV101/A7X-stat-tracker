"use client";

import { useId, useState, type FormEvent } from "react";

import { moderateProfile, removeProfileImage } from "@/app/dev/user-actions";
import { Button, Input, Textarea } from "@/components/ui";
import { USERNAME_HINT, validateUsername } from "@/lib/auth/validation";
import {
  BIO_MAX,
  charCount,
  NICKNAME_MAX,
  normalizeBio,
  normalizeNickname,
  validateBio,
  validateNickname,
} from "@/lib/profile/validation";

import { DevActionButton, DevResult, disabledLook, useDevAction } from "./dev-action";

type Fields = { username: string; nickname: string; bio: string };

/**
 * Profile moderation on the user page (#34, every staff role): username, nickname and bio, and
 * removing the picture or banner. Same rules as the user's own forms (#16/#17); empty nickname or
 * bio = none. Submits via `onSubmit` (no form reset, see #32).
 */
export function DevModerationForm({
  userId,
  name,
  initial,
  avatarUrl,
  bannerUrl,
}: {
  userId: string;
  name: string;
  initial: Fields;
  avatarUrl: string | null;
  bannerUrl: string | null;
}) {
  const id = useId();
  const [values, setValues] = useState<Fields>(initial);
  const [errors, setErrors] = useState<Partial<Fields>>({});
  const { pending, result, setResult, run } = useDevAction();
  const fieldId = (field: keyof Fields) => `${id}-${field}`;

  function change(field: keyof Fields, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (result) setResult(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const theProfile = (message: string | null) => message?.replace(/^Your /, "The ") ?? undefined;
    const next: Partial<Fields> = {
      username: theProfile(validateUsername(values.username.trim())),
      nickname: theProfile(validateNickname(normalizeNickname(values.nickname))),
      bio: theProfile(validateBio(normalizeBio(values.bio))),
    };
    const first = (Object.keys(next) as (keyof Fields)[]).find((field) => next[field]);
    setErrors(next);
    if (first) {
      document.getElementById(fieldId(first))?.focus();
      return;
    }
    run(
      () => moderateProfile(userId, values),
      () =>
        setValues({
          ...values,
          nickname: normalizeNickname(values.nickname),
          bio: normalizeBio(values.bio),
        }),
    );
  }

  const serverField =
    result?.status === "error" && result.field ? (result.field as keyof Fields) : null;
  const errorFor = (field: keyof Fields) =>
    errors[field] ??
    (serverField === field && result?.status === "error" ? result.message : undefined);

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={submit}
        noValidate
        aria-label={`Edit ${name}'s profile`}
        className="flex flex-col gap-4"
      >
        <Input
          id={fieldId("username")}
          label="Username"
          hint={`${USERNAME_HINT} Changing it changes their profile link.`}
          value={values.username}
          onChange={(event) => change("username", event.target.value)}
          error={errorFor("username")}
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
        />
        <Input
          id={fieldId("nickname")}
          label="Nickname"
          hint={`Leave empty for none. ${charCount(normalizeNickname(values.nickname))} / ${NICKNAME_MAX}`}
          value={values.nickname}
          onChange={(event) => change("nickname", event.target.value)}
          error={errorFor("nickname")}
          autoComplete="off"
          maxLength={NICKNAME_MAX * 2}
        />
        <Textarea
          id={fieldId("bio")}
          label="Bio"
          hint={`Leave empty for none. ${charCount(normalizeBio(values.bio))} / ${BIO_MAX}`}
          value={values.bio}
          onChange={(event) => change("bio", event.target.value)}
          error={errorFor("bio")}
          rows={4}
          maxLength={BIO_MAX * 2}
        />
        {result && !(result.status === "error" && serverField) && <DevResult result={result} />}
        <div>
          <Button type="submit" aria-disabled={pending} className={disabledLook}>
            {pending ? "Saving…" : "Save profile"}
          </Button>
        </div>
      </form>

      <div className="border-border grid gap-4 border-t pt-5 sm:grid-cols-2">
        <ImageRow
          label="Profile picture"
          url={avatarUrl}
          aspect="aspect-square w-20"
          action={removeProfileImage.bind(null, userId, "avatar")}
          name={name}
        />
        <ImageRow
          label="Banner"
          url={bannerUrl}
          aspect="aspect-[3/1] w-48"
          action={removeProfileImage.bind(null, userId, "banner")}
          name={name}
        />
      </div>
    </div>
  );
}

function ImageRow({
  label,
  url,
  aspect,
  action,
  name,
}: {
  label: string;
  url: string | null;
  aspect: string;
  action: Parameters<typeof DevActionButton>[0]["action"];
  name: string;
}) {
  const lower = label.toLowerCase();
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-foreground text-sm font-semibold">{label}</h3>
      {url ? (
        <>
          <div className={`border-border relative overflow-hidden rounded-sm border ${aspect}`}>
            {/* Supabase Storage URL; plain img like Avatar and ProfileBanner. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`${name}'s current ${lower}`} className="size-full object-cover" />
          </div>
          <DevActionButton
            action={action}
            variant="danger"
            confirm={{
              title: `Remove ${name}'s ${lower}?`,
              description: `The ${lower} is deleted for good. They can upload a new one.`,
              confirmLabel: `Remove ${lower}`,
              danger: true,
            }}
          >
            Remove {lower}
          </DevActionButton>
        </>
      ) : (
        <p className="text-muted text-sm">No {lower}.</p>
      )}
    </div>
  );
}
