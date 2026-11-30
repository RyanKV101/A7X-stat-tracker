"use client";

import { useState } from "react";
import Cropper, { type Area } from "react-easy-crop";

import { FormAlert } from "@/components/auth/form-alert";
import { Button, Modal } from "@/components/ui";
import { PROFILE_IMAGE_SPECS, type ProfileImageKind } from "@/lib/profile/images";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

type ImageCropDialogProps = {
  kind: ProfileImageKind;
  /** Object URL of the picked file; null closes the dialog. */
  src: string | null;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (area: Area) => void;
};

/**
 * Crop step before uploading (#16): drag to position, zoom with the slider, scroll or pinch.
 * The crop area is focusable and moves with the arrow keys. Square (round preview) for the
 * profile picture, 3:1 for the banner.
 */
export function ImageCropDialog({
  kind,
  src,
  saving,
  error,
  onCancel,
  onSave,
}: ImageCropDialogProps) {
  const spec = PROFILE_IMAGE_SPECS[kind];
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [lastSrc, setLastSrc] = useState(src);

  // A new image starts centred and unzoomed.
  if (src !== lastSrc) {
    setLastSrc(src);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
  }

  const title = kind === "avatar" ? "Crop your profile picture" : "Crop your banner";

  return (
    <Modal
      open={src !== null}
      onClose={() => {
        if (!saving) onCancel();
      }}
      title={title}
      description="Drag to position, zoom with the slider or by scrolling. You can also focus the image and use the arrow keys."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={() => area && onSave(area)}
            disabled={saving || !area}
            aria-disabled={saving || !area}
          >
            {saving ? "Saving…" : `Save ${spec.noun}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div
          className={
            kind === "avatar"
              ? "bg-ink-950 border-border relative h-72 overflow-hidden rounded-md border sm:h-80"
              : "bg-ink-950 border-border relative h-56 overflow-hidden rounded-md border sm:h-72"
          }
        >
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              aspect={spec.aspect}
              cropShape={kind === "avatar" ? "round" : "rect"}
              showGrid={kind === "banner"}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
              cropperProps={{ "aria-label": `Crop area for your ${spec.noun}` }}
              mediaProps={{ alt: "" }}
              style={{
                cropAreaStyle: {
                  border: "2px solid var(--color-gold-400)",
                  color: "rgb(11 9 10 / 0.72)",
                },
              }}
            />
          )}
        </div>

        <div className="flex items-center gap-4">
          <label htmlFor={`${kind}-zoom`} className="text-muted text-sm font-medium">
            Zoom
          </label>
          <input
            id={`${kind}-zoom`}
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.currentTarget.value))}
            aria-valuetext={`${Math.round(zoom * 100)}%`}
            disabled={saving}
            className="accent-gold-400 h-2 flex-1 cursor-pointer"
          />
        </div>

        {error && <FormAlert>{error}</FormAlert>}
      </div>
    </Modal>
  );
}
