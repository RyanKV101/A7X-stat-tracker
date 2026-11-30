"use client";

import { useState } from "react";

import { cn } from "@/lib/cn";

/**
 * The 3:1 banner across the top of a profile (#16). Without a banner (or when it fails to
 * load) it shows a dark crimson/gold gradient instead. Decorative: no alt text.
 */
export function ProfileBanner({ src, className }: { src: string | null; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <div
      className={cn(
        "from-crimson-900 via-ink-900 to-gold-900 relative aspect-[3/1] w-full overflow-hidden bg-linear-to-br",
        className,
      )}
    >
      {showImage && (
        // Images come from Supabase Storage; plain img like Avatar (no next/image config needed).
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt=""
          className="size-full object-cover"
          onError={() => setFailedSrc(src)}
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) setFailedSrc(src);
          }}
        />
      )}
    </div>
  );
}
