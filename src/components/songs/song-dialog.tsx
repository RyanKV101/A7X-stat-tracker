"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { CloseIcon, ExternalLinkIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import { backstoryParagraphs } from "@/lib/song-backstory";
import type { SongListItem } from "@/lib/songs";
import { songHref } from "@/lib/songs-paths";
import { spotifyWebUrl } from "@/lib/spotify";

import { AlbumCover } from "./album-cover";
import { BatWing } from "./bat-wing";
import {
  animateBackdrop,
  CLOSE_MS,
  flyClose,
  flyOpen,
  hideGhost,
  type FlightParts,
} from "./song-flight";

const FADE_MS = 200;
/** Opened from a link (no card on screen): the panel rises in. */
const RISE_MS = 600;

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function cardOf(slug: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-song-card="${CSS.escape(slug)}"]`);
}

/** Card rect only when it's (partly) on screen; flying from far off screen looks broken. */
function visibleRect(element: HTMLElement | null): DOMRect | null {
  const rect = element?.getBoundingClientRect();
  if (!rect || rect.width === 0) return null;
  if (rect.bottom < 0 || rect.top > window.innerHeight) return null;
  return rect;
}

type SongDialogProps = {
  /** The open song, from `?song=<slug>`; null = closed. */
  song: SongListItem | null;
  /** Asks to close (Esc, close button, click outside). The parent updates the URL. */
  onClose: () => void;
};

/**
 * An opened song (#45): its card lifts out of the grid, two bat wings unfold and carry it to the
 * middle, and it turns over into a liner-notes page with the backstory (see song-flight.ts).
 * Built on the native <dialog> (focus trap, inert page, Esc). With reduced motion it only fades.
 * Closing turns it back and glides it into its spot, and gives the card's button focus again.
 */
export function SongDialog({ song, onClose }: SongDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const flightRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const ghostFaceRef = useRef<HTMLDivElement>(null);
  const leftWingRef = useRef<SVGSVGElement>(null);
  const rightWingRef = useRef<SVGSVGElement>(null);
  const headingId = useId();
  // The song on screen. Stays set while the closing flight plays, after `song` became null.
  const [shown, setShown] = useState<SongListItem | null>(song);
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  if (song && song.slug !== shown?.slug) {
    setShown(song);
    setCopied("idle");
  }
  const shownSlug = shown?.slug ?? null;

  function flightParts(): FlightParts | null {
    const dialog = dialogRef.current;
    const panel = flightRef.current;
    const ghost = ghostRef.current;
    const ghostFace = ghostFaceRef.current;
    if (!dialog || !panel || !ghost || !ghostFace) return null;
    return { dialog, panel, ghost, ghostFace, wings: [leftWingRef.current, rightWingRef.current] };
  }

  // Open: show the dialog, then fly the card out of the grid and turn it over.
  useLayoutEffect(() => {
    const parts = flightParts();
    if (!shownSlug || !parts) return;
    const { dialog, panel } = parts;
    const card = cardOf(shownSlug);
    const rect = reducedMotion() ? null : visibleRect(card);
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus();
    panel.getAnimations().forEach((animation) => animation.cancel());

    if (card && rect) {
      card.setAttribute("data-lifted", "");
      animateBackdrop(dialog, [0, 1], 1200);
      void flyOpen(parts, card, rect);
      return;
    }
    card?.setAttribute("data-lifted", "");
    const duration = reducedMotion() ? FADE_MS : RISE_MS;
    animateBackdrop(dialog, [0, 1], duration);
    panel.animate(
      reducedMotion()
        ? { opacity: [0, 1] }
        : [
            { opacity: 0, transform: "translateY(24px) scale(0.97)" },
            { opacity: 1, transform: "none" },
          ],
      { duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    // Runs again only when another song opens.
  }, [shownSlug]);

  // Close: turn back and glide into the grid (or fade), then close the dialog and focus the card.
  useEffect(() => {
    const parts = flightParts();
    if (song || !shownSlug || !parts) return;
    const { dialog, panel } = parts;
    let cancelled = false;
    let finished = false;
    const card = cardOf(shownSlug);
    const rect = reducedMotion() ? null : visibleRect(card);
    hideGhost(parts);

    let done: Promise<unknown>;
    if (card && rect) {
      animateBackdrop(dialog, [1, 0], CLOSE_MS - 500, 400);
      done = flyClose(parts, card, rect);
    } else {
      animateBackdrop(dialog, [1, 0], FADE_MS);
      done = panel.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: "forwards" }).finished;
    }

    function finish() {
      if (cancelled) return;
      finished = true;
      // The ghost sits exactly on the card now: swap them without a flash.
      card?.removeAttribute("data-lifted");
      if (parts) hideGhost(parts);
      dialog.close();
      dialog.getAnimations().forEach((animation) => animation.cancel());
      panel.getAnimations().forEach((animation) => animation.cancel());
      setShown(null);
      card?.querySelector<HTMLElement>("[data-song-open]")?.focus();
    }
    done.then(finish, finish);
    return () => {
      // Opened again before the flight back ended (e.g. Back then Forward): stay open.
      cancelled = true;
      if (finished || !parts) return;
      hideGhost(parts);
      panel.getAnimations().forEach((animation) => animation.cancel());
      dialog.getAnimations().forEach((animation) => animation.cancel());
      card?.setAttribute("data-lifted", "");
    };
  }, [song, shownSlug]);

  // Leaving the page with a song open: give the card back.
  useEffect(() => {
    if (!shownSlug) return;
    return () => cardOf(shownSlug)?.removeAttribute("data-lifted");
  }, [shownSlug]);

  async function copyLink() {
    if (!shown) return;
    try {
      await navigator.clipboard.writeText(
        new URL(songHref(shown.slug), window.location.origin).href,
      );
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  const spotifyUrl = shown ? spotifyWebUrl(shown.spotifyUri) : null;
  const paragraphs = backstoryParagraphs(shown?.backstory ?? null);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="text-foreground backdrop:bg-ink-950/80 m-0 size-full max-h-none max-w-none overflow-x-hidden overflow-y-auto overscroll-contain bg-transparent p-3 backdrop:backdrop-blur-[3px] open:flex sm:p-8"
    >
      {/* The flying copy of the card with its wings (song-flight.ts fills and moves it). */}
      <div
        ref={ghostRef}
        aria-hidden="true"
        className="pointer-events-none fixed z-10 hidden origin-center will-change-transform"
      >
        <BatWing
          ref={leftWingRef}
          side="left"
          className="absolute top-[6%] right-full -mr-[14%] w-[165%] origin-[right_21%] opacity-0 drop-shadow-[0_22px_28px_rgb(0_0_0/0.8)] will-change-transform"
        />
        <BatWing
          ref={rightWingRef}
          side="right"
          className="absolute top-[6%] left-full -ml-[14%] w-[165%] origin-[left_21%] opacity-0 drop-shadow-[0_22px_28px_rgb(0_0_0/0.8)] will-change-transform"
        />
        <div ref={ghostFaceRef} className="relative size-full rounded-lg" />
      </div>
      {shown && (
        // Clicks on the empty space around the card fall through to the dialog: closes it.
        <div className="pointer-events-none m-auto flex w-full max-w-3xl justify-center">
          <div ref={flightRef} className="pointer-events-auto relative w-full">
            <article className="border-gold-700 bg-surface shadow-raised relative rounded-sm border p-5 sm:p-10">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="text-muted hover:bg-surface-raised hover:text-foreground absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-sm transition-colors"
              >
                <CloseIcon aria-hidden="true" className="size-5" />
              </button>
              <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-10">
                <div className="flex items-start gap-4 pr-10 md:flex-col md:pr-0">
                  <AlbumCover
                    src={shown.album.coverUrl}
                    album={shown.album.title}
                    sizes="(min-width: 768px) 240px, 112px"
                    className="w-28 shrink-0 rounded-sm md:w-full"
                  />
                  <div className="flex min-w-0 flex-col gap-3">
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                      <dt className="text-subtle">Album</dt>
                      <dd className="min-w-0">{shown.album.title}</dd>
                      <dt className="text-subtle">Year</dt>
                      <dd className="tabular-nums">{shown.album.releaseYear}</dd>
                      <dt className="text-subtle">Length</dt>
                      <dd className="tabular-nums">{formatDuration(shown.durationMs)}</dd>
                    </dl>
                    {spotifyUrl && (
                      <a
                        href={spotifyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-gold-300 inline-flex items-center gap-1 self-start text-sm font-semibold hover:underline focus-visible:underline"
                      >
                        Open on Spotify
                        <span className="sr-only"> (opens in a new tab)</span>
                        <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-5 md:pr-6">
                  <div className="flex flex-col gap-2">
                    <p className="font-display text-gold-400 text-xs tracking-[0.18em] uppercase">
                      Liner notes
                    </p>
                    <h2
                      id={headingId}
                      ref={headingRef}
                      tabIndex={-1}
                      className="font-display text-foreground text-3xl leading-tight font-semibold outline-none sm:text-4xl"
                    >
                      {shown.title}
                    </h2>
                  </div>
                  <div className="divider-ornament" />
                  {paragraphs.length > 0 ? (
                    <div className="text-muted flex max-w-[60ch] flex-col gap-4 leading-relaxed">
                      {paragraphs.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-subtle text-sm">No backstory for this song yet.</p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                    <Button type="button" variant="outline" size="sm" onClick={copyLink}>
                      Copy link
                    </Button>
                    <p role="status" className="text-subtle text-sm">
                      {copied === "copied" && "Link copied."}
                      {copied === "failed" && "Couldn't copy it; the link is in the address bar."}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      )}
    </dialog>
  );
}
