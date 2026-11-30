"use client";

import { useRef, useState, type ChangeEvent } from "react";
import type { Area } from "react-easy-crop";

import { removeProfileImage, saveProfileImage } from "@/app/profile/actions";
import { FormAlert } from "@/components/auth/form-alert";
import { CameraIcon, ImageIcon, TrashIcon } from "@/components/icons";
import { Avatar, Button, Card } from "@/components/ui";
import { cropImage, imageDimensions } from "@/lib/profile/crop";
import {
  ACCEPTED_IMAGE_HINT,
  ACCEPTED_IMAGE_TYPES,
  checkImageDimensions,
  checkImageFile,
  PROFILE_IMAGE_SPECS,
  PROFILE_IMAGES_BUCKET,
  profileImagePath,
  type ProfileImageKind,
} from "@/lib/profile/images";
import { createClient } from "@/lib/supabase/client";

import { ImageCropDialog } from "./image-crop-dialog";
import { ProfileBanner } from "./profile-banner";

type Status = { kind: ProfileImageKind; tone: "error" | "success"; text: string };

type ProfileImagesEditorProps = {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
};

const UPLOAD_FAILED = "Uploading didn't work. Check your connection and try again.";

/**
 * Profile picture + banner (#16): a preview of the top of the profile, with pick -> crop ->
 * upload for both images. The browser uploads straight to Supabase Storage (own folder only,
 * enforced by Storage RLS), then `saveProfileImage` points the profile at the new file.
 */
export function ProfileImagesEditor({
  userId,
  displayName,
  username,
  avatarUrl,
  bannerUrl,
}: ProfileImagesEditorProps) {
  const [urls, setUrls] = useState({ avatar: avatarUrl, banner: bannerUrl });
  const [editing, setEditing] = useState<{ kind: ProfileImageKind; src: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ProfileImageKind | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const inputs = {
    avatar: useRef<HTMLInputElement>(null),
    banner: useRef<HTMLInputElement>(null),
  };

  async function onFileChosen(kind: ProfileImageKind, event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = ""; // so picking the same file again still triggers a change
    if (!file) return;
    setStatus(null);

    const fileError = checkImageFile(file);
    if (fileError) return setStatus({ kind, tone: "error", text: fileError });

    const src = URL.createObjectURL(file);
    try {
      const { width, height } = await imageDimensions(src);
      const sizeError = checkImageDimensions(kind, width, height);
      if (sizeError) {
        URL.revokeObjectURL(src);
        return setStatus({ kind, tone: "error", text: sizeError });
      }
    } catch {
      URL.revokeObjectURL(src);
      return setStatus({
        kind,
        tone: "error",
        text: "That image couldn't be opened. Try another file.",
      });
    }
    setCropError(null);
    setEditing({ kind, src });
  }

  function closeCropper() {
    if (editing) URL.revokeObjectURL(editing.src);
    setEditing(null);
    setCropError(null);
  }

  async function onSave(area: Area) {
    if (!editing) return;
    const { kind, src } = editing;
    setSaving(true);
    setCropError(null);
    try {
      const { blob, extension, contentType } = await cropImage(src, area, kind);
      const path = profileImagePath(userId, kind, extension);
      const { error } = await createClient()
        .storage.from(PROFILE_IMAGES_BUCKET)
        // Every upload has a new name, so it can be cached forever.
        .upload(path, blob, { contentType, cacheControl: "31536000", upsert: false });
      if (error) return setCropError(UPLOAD_FAILED);

      const result = await saveProfileImage(kind, path);
      if (result.status === "error") return setCropError(result.message);

      setUrls((current) => ({ ...current, [kind]: result.url }));
      closeCropper();
      setStatus({
        kind,
        tone: "success",
        text: `Your ${PROFILE_IMAGE_SPECS[kind].noun} is saved.`,
      });
    } catch {
      setCropError(UPLOAD_FAILED);
    } finally {
      setSaving(false);
    }
  }

  async function onRemove(kind: ProfileImageKind) {
    setRemoving(kind);
    setStatus(null);
    try {
      const result = await removeProfileImage(kind);
      if (result.status === "error") {
        setStatus({ kind, tone: "error", text: result.message });
      } else {
        setUrls((current) => ({ ...current, [kind]: null }));
        setStatus({
          kind,
          tone: "success",
          text: `Your ${PROFILE_IMAGE_SPECS[kind].noun} is removed.`,
        });
      }
    } catch {
      setStatus({ kind, tone: "error", text: "Something went wrong. Please try again." });
    } finally {
      setRemoving(null);
    }
  }

  function controls(kind: ProfileImageKind, title: string, description: string) {
    const hasImage = Boolean(urls[kind]);
    const busy = saving || removing !== null;
    const Icon = kind === "avatar" ? CameraIcon : ImageIcon;
    const noun = kind === "avatar" ? "picture" : "banner";

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-foreground font-display text-base font-semibold">{title}</h3>
          <p className="text-subtle text-xs">
            {description} {ACCEPTED_IMAGE_HINT}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => inputs[kind].current?.click()}
            disabled={busy}
          >
            <Icon className="size-4" />
            {hasImage ? `Change ${noun}` : `Upload ${noun}`}
          </Button>
          {hasImage && (
            <Button variant="ghost" size="sm" onClick={() => onRemove(kind)} disabled={busy}>
              <TrashIcon className="size-4" />
              {removing === kind ? "Removing…" : "Remove"}
            </Button>
          )}
          <input
            ref={inputs[kind]}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => onFileChosen(kind, event)}
          />
        </div>
        {status?.kind === kind && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      </div>
    );
  }

  return (
    <section aria-labelledby="profile-images-heading">
      <Card className="overflow-hidden">
        <ProfileBanner src={urls.banner} />
        <div className="flex flex-col gap-6 px-6 pb-6">
          <div className="-mt-12 flex flex-wrap items-end gap-4 sm:-mt-16">
            <Avatar name={displayName} src={urls.avatar} size="2xl" ring />
            <div className="flex min-w-0 flex-col pb-1">
              <p className="font-display text-foreground truncate text-xl font-semibold">
                {displayName}
              </p>
              <p className="text-muted truncate text-sm">@{username}</p>
            </div>
          </div>
          <h2 id="profile-images-heading" className="text-h3 text-foreground">
            Pictures
          </h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {controls("avatar", "Profile picture", "Square, shown as a circle next to your name.")}
            {controls("banner", "Banner", "Wide image (3:1) across the top of your profile.")}
          </div>
        </div>
      </Card>

      <ImageCropDialog
        kind={editing?.kind ?? "avatar"}
        src={editing?.src ?? null}
        saving={saving}
        error={cropError}
        onCancel={closeCropper}
        onSave={onSave}
      />
    </section>
  );
}
