/**
 * Browser-only helpers for the image cropper (#16): read a picked file's size and turn the
 * chosen crop into a small WebP (or JPEG where the browser can't encode WebP, e.g. older Safari).
 */

import {
  MAX_STORED_IMAGE_BYTES,
  outputSize,
  type ProfileImageKind,
  type StoredImageExtension,
} from "./images";

export type CropArea = { x: number; y: number; width: number; height: number };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image-load-failed"));
    image.src = src;
  });
}

/** Natural size of an image URL (object URL of the picked file); rejects when it can't be decoded. */
export async function imageDimensions(src: string): Promise<{ width: number; height: number }> {
  const image = await loadImage(src);
  return { width: image.naturalWidth, height: image.naturalHeight };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

const ATTEMPTS: { type: string; extension: StoredImageExtension; quality: number }[] = [
  { type: "image/webp", extension: "webp", quality: 0.86 },
  { type: "image/jpeg", extension: "jpg", quality: 0.88 },
  { type: "image/jpeg", extension: "jpg", quality: 0.72 },
];

/**
 * Draws `area` (in source pixels, from react-easy-crop) onto a canvas of the stored size and
 * encodes it. Browsers apply the photo's EXIF rotation when decoding, so the crop matches what
 * was shown.
 */
export async function cropImage(
  src: string,
  area: CropArea,
  kind: ProfileImageKind,
): Promise<{ blob: Blob; extension: StoredImageExtension; contentType: string }> {
  const image = await loadImage(src);
  const { width, height } = outputSize(kind, area.width);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas-unavailable");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  // JPEG has no transparency: give transparent PNGs the site's background instead of black.
  context.fillStyle = "#0b090a";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, width, height);

  for (const attempt of ATTEMPTS) {
    const blob = await toBlob(canvas, attempt.type, attempt.quality);
    // Browsers that can't encode the type silently fall back to PNG: skip those results.
    if (blob && blob.type === attempt.type && blob.size <= MAX_STORED_IMAGE_BYTES) {
      return { blob, extension: attempt.extension, contentType: attempt.type };
    }
  }
  throw new Error("encode-failed");
}
