/**
 * Profile picture and banner rules (#16). Pure, so the browser (file checks, crop size, upload
 * path) and the server action (path check) agree. Keep the path pattern in sync with the
 * `profiles_avatar_path_format` / `profiles_banner_path_format` checks and the bucket settings
 * in migration 20261201090000_profile_setup.sql.
 */

export const PROFILE_IMAGES_BUCKET = "profile-images";

export const PROFILE_IMAGE_KINDS = ["avatar", "banner"] as const;
export type ProfileImageKind = (typeof PROFILE_IMAGE_KINDS)[number];

export type ProfileImageSpec = {
  /** Lowercase noun for messages: "profile picture", "banner". */
  noun: string;
  /** Width / height of the crop. */
  aspect: number;
  /** Size of the stored image (smaller crops are not scaled up). */
  width: number;
  height: number;
  /** Smallest original we accept, so the result isn't a blurry mess. */
  minWidth: number;
  minHeight: number;
};

export const PROFILE_IMAGE_SPECS: Record<ProfileImageKind, ProfileImageSpec> = {
  avatar: {
    noun: "profile picture",
    aspect: 1,
    width: 512,
    height: 512,
    minWidth: 200,
    minHeight: 200,
  },
  banner: {
    noun: "banner",
    aspect: 3,
    width: 1500,
    height: 500,
    minWidth: 600,
    minHeight: 200,
  },
};

/** Limit for the photo someone picks; the cropped upload is much smaller (bucket max 2 MB). */
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_STORED_IMAGE_BYTES = 2 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACCEPTED_IMAGE_HINT = "JPG, PNG or WebP, max 5 MB.";

export type StoredImageExtension = "webp" | "jpg";

export function isProfileImageKind(value: unknown): value is ProfileImageKind {
  return value === "avatar" || value === "banner";
}

/** Checks the picked file before it's opened. Returns an error message or null. */
export function checkImageFile(file: { type: string; size: number }): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "That file type isn't supported. Pick a JPG, PNG or WebP image.";
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return "That image is larger than 5 MB. Pick a smaller one.";
  }
  if (file.size === 0) return "That file is empty.";
  return null;
}

/** Checks the decoded image's size. Returns an error message or null. */
export function checkImageDimensions(
  kind: ProfileImageKind,
  width: number,
  height: number,
): string | null {
  const spec = PROFILE_IMAGE_SPECS[kind];
  if (width < spec.minWidth || height < spec.minHeight) {
    return `That image is too small for a ${spec.noun}. Use one of at least ${spec.minWidth} × ${spec.minHeight} pixels.`;
  }
  return null;
}

/** Size of the stored image for a crop of `cropWidth` source pixels (never upscaled). */
export function outputSize(kind: ProfileImageKind, cropWidth: number) {
  const spec = PROFILE_IMAGE_SPECS[kind];
  const width = Math.max(1, Math.min(spec.width, Math.round(cropWidth)));
  return { width, height: Math.max(1, Math.round(width / spec.aspect)) };
}

/** `<user id>/<kind>-<timestamp>.<ext>`: the user's own folder, a new name for every upload. */
export function profileImagePath(
  userId: string,
  kind: ProfileImageKind,
  extension: StoredImageExtension,
  now: number = Date.now(),
): string {
  return `${userId}/${kind}-${Math.trunc(now)}.${extension}`;
}

const PATH_PATTERN = /^([0-9a-f-]{36})\/(avatar|banner)-[0-9]{1,16}\.(webp|jpg)$/;

/** True when `path` is an image path of this kind inside this user's folder. */
export function isOwnProfileImagePath(
  path: string,
  userId: string,
  kind: ProfileImageKind,
): boolean {
  const match = PATH_PATTERN.exec(path);
  return match !== null && match[1] === userId && match[2] === kind;
}
