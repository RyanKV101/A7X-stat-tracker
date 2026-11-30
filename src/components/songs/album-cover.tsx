"use client";

import Image from "next/image";
import { useState } from "react";

import { SongsIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

type AlbumCoverProps = {
  src: string | null;
  /** Album title, used in the alt text. */
  album: string;
  /** Rendered width hint for the image optimizer, see next/image `sizes`. */
  sizes: string;
  className?: string;
};

/**
 * Square album cover that lazy-loads. Shows a placeholder when there's
 * no cover URL or the image fails to load.
 */
export function AlbumCover({ src, album, sizes, className }: AlbumCoverProps) {
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed;

  return (
    <div
      className={cn(
        "border-border bg-surface-raised relative aspect-square overflow-hidden rounded-md border",
        className,
      )}
    >
      {showImage ? (
        <Image
          src={src}
          alt={`Cover of ${album}`}
          fill
          sizes={sizes}
          loading="lazy"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          role="img"
          aria-label={`No cover available for ${album}`}
          className="from-ink-800 to-ink-900 text-gold-600 flex size-full flex-col items-center justify-center gap-2 bg-linear-to-br p-3 text-center"
        >
          <SongsIcon className="size-8" />
          <span className="text-subtle line-clamp-2 text-xs">{album}</span>
        </div>
      )}
    </div>
  );
}
