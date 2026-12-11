"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type FormEvent } from "react";

import {
  createRelease,
  previewSpotifyRelease,
  type SpotifyPreviewResult,
} from "@/app/dev/content-actions";
import { AlbumCover } from "@/components/songs/album-cover";
import { Badge, Button, Input, Select } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import {
  albumDraftErrors,
  albumSlugError,
  ALBUM_TYPE_LABELS,
  ALBUM_TYPES,
  defaultTrackSelection,
  spotifyAlbumId,
  type AlbumType,
  type SpotifyReleasePreview,
} from "@/lib/dev/discography";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

type Details = { slug: string; title: string; albumType: AlbumType; releaseYear: string };
type DetailField = keyof Details | "tracks";

/**
 * "Add a release" in the dev panel (#35, owner + devs): paste a Spotify album link, the server reads
 * the album (title, year, cover, tracks), you check the name, type, year and which songs to take
 * (live versions, songs by other artists and songs already in the discography start unticked),
 * then add it. The server reads Spotify again when adding, so only the choices come from here.
 */
export function DevAddRelease({ takenSlugs }: { takenSlugs: string[] }) {
  const id = useId();
  const router = useRouter();
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [preview, setPreview] = useState<SpotifyReleasePreview | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Partial<Record<DetailField, string>>>({});
  const { pending, result, setResult, run } = useDevAction();

  function load(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    if (!spotifyAlbumId(link)) {
      setLinkError("Paste a Spotify album link, like https://open.spotify.com/album/…");
      document.getElementById(`${id}-link`)?.focus();
      return;
    }
    setLinkError(null);
    setResult(null);
    startLoading(async () => {
      let next: SpotifyPreviewResult;
      try {
        next = await previewSpotifyRelease(link);
      } catch {
        next = {
          status: "error",
          message: "Couldn't reach the server. Check your connection and try again.",
        };
      }
      if (next.status === "error") {
        setPreview(null);
        setLinkError(next.message);
        document.getElementById(`${id}-link`)?.focus();
        return;
      }
      setPreview(next.preview);
      setDetails({
        slug: next.preview.slug,
        title: next.preview.title,
        albumType: next.preview.albumType,
        releaseYear: String(next.preview.releaseYear),
      });
      setPicked(new Set(defaultTrackSelection(next.preview.tracks)));
      setErrors({});
    });
  }

  // Focus the preview's heading once it's on screen (it renders when the transition commits).
  useEffect(() => {
    if (preview) document.getElementById(`${id}-preview`)?.focus();
  }, [preview, id]);

  function change(field: keyof Details, value: string) {
    setDetails((current) => (current ? { ...current, [field]: value } : current));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (result) setResult(null);
  }

  function toggle(uri: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(uri)) next.delete(uri);
      else next.add(uri);
      return next;
    });
    setErrors((current) => ({ ...current, tracks: undefined }));
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (pending || !preview || !details) return;
    const found: Partial<Record<DetailField, string>> = {
      slug: albumSlugError(details.slug.trim().toLowerCase(), takenSlugs) ?? undefined,
      ...albumDraftErrors({ ...details, releaseDate: "", coverUrl: "" }),
      tracks: picked.size === 0 ? "Pick at least one song to add." : undefined,
    };
    const first = (["title", "slug", "albumType", "releaseYear", "tracks"] as const).find(
      (f) => found[f],
    );
    if (first) {
      setErrors(found);
      document.getElementById(first === "tracks" ? `${id}-tracks` : `${id}-${first}`)?.focus();
      return;
    }
    run(
      () =>
        createRelease({
          spotifyLink: preview.spotifyUri.replace("spotify:album:", ""),
          ...details,
          tracks: [...picked],
        }),
      (ok) => {
        if (ok.status === "ok" && ok.id) router.push(`/dev/discography/${ok.id}`);
      },
    );
  }

  const serverField =
    result?.status === "error" ? (result.field as DetailField | undefined) : undefined;
  const errorOf = (field: DetailField) =>
    errors[field] ??
    (serverField === field && result?.status === "error" ? result.message : undefined);

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={load}
        noValidate
        aria-label="Load from Spotify"
        className="flex flex-col gap-3 sm:flex-row sm:items-start"
      >
        <Input
          id={`${id}-link`}
          label="Spotify album link"
          placeholder="https://open.spotify.com/album/…"
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            setLinkError(null);
          }}
          error={linkError ?? undefined}
          hint="Share → Copy album link in Spotify."
          autoComplete="off"
          spellCheck={false}
          className="flex-1"
        />
        <Button
          type="submit"
          variant="outline"
          aria-disabled={loading}
          className={`${disabledLook} sm:mt-6`}
        >
          {loading ? "Loading…" : "Load album"}
        </Button>
      </form>

      {preview && details && (
        <form
          onSubmit={add}
          noValidate
          aria-labelledby={`${id}-preview`}
          className="border-border flex flex-col gap-5 border-t pt-6"
        >
          <div className="flex items-start gap-4">
            <AlbumCover
              src={preview.coverUrl}
              album={preview.title}
              sizes="96px"
              className="size-24 shrink-0"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <h3
                id={`${id}-preview`}
                tabIndex={-1}
                className="text-h3 text-foreground outline-none"
              >
                {preview.title}
              </h3>
              <p className="text-muted text-sm">
                From Spotify · {preview.tracks.length}{" "}
                {preview.tracks.length === 1 ? "track" : "tracks"}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id={`${id}-title`}
              label="Title"
              value={details.title}
              onChange={(event) => change("title", event.target.value)}
              error={errorOf("title")}
              hint="Drop Spotify suffixes like “(Deluxe Edition)” if we show it as the album."
            />
            <Input
              id={`${id}-slug`}
              label="Slug"
              value={details.slug}
              onChange={(event) => change("slug", event.target.value)}
              error={errorOf("slug")}
              hint="Used in song filter links (?album=…). Can't be changed later."
              autoComplete="off"
              spellCheck={false}
            />
            <Select
              id={`${id}-albumType`}
              label="Type"
              value={details.albumType}
              onChange={(event) => change("albumType", event.target.value)}
              options={ALBUM_TYPES.map((t) => ({ value: t, label: ALBUM_TYPE_LABELS[t] }))}
              error={errorOf("albumType")}
            />
            <Input
              id={`${id}-releaseYear`}
              label="Release year"
              inputMode="numeric"
              value={details.releaseYear}
              onChange={(event) => change("releaseYear", event.target.value)}
              error={errorOf("releaseYear")}
              hint="Also used for every song."
            />
          </div>

          <fieldset
            id={`${id}-tracks`}
            tabIndex={-1}
            className="flex flex-col gap-2 outline-none"
            aria-describedby={errorOf("tracks") ? `${id}-tracks-error` : undefined}
          >
            <legend className="text-muted mb-2 text-sm font-medium">
              Songs to add ({picked.size} of {preview.tracks.length})
            </legend>
            <ul className="border-border divide-border divide-y rounded-sm border">
              {preview.tracks.map((track) => (
                <li key={track.spotifyUri}>
                  <label className="hover:bg-surface-raised flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={picked.has(track.spotifyUri)}
                      onChange={() => toggle(track.spotifyUri)}
                      className="accent-gold-400 mt-0.5 size-4 shrink-0"
                    />
                    <span className="text-subtle w-10 shrink-0 tabular-nums">
                      {track.discNumber > 1 && `${track.discNumber}.`}
                      {track.trackNumber}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="text-foreground">{track.title}</span>
                      {track.title !== track.spotifyTitle && (
                        <span className="text-subtle text-xs">
                          On Spotify: {track.spotifyTitle}
                        </span>
                      )}
                      {(track.live || track.otherArtist || track.alreadyOn) && (
                        <span className="flex flex-wrap gap-1.5">
                          {track.live && <Badge variant="outline">Live</Badge>}
                          {track.otherArtist && <Badge variant="outline">Other artist</Badge>}
                          {track.alreadyOn && (
                            <Badge variant="crimson">Already on {track.alreadyOn}</Badge>
                          )}
                        </span>
                      )}
                    </span>
                    <span className="text-muted shrink-0 tabular-nums">
                      {formatDuration(track.durationMs)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {errorOf("tracks") && (
              <p id={`${id}-tracks-error`} className="text-danger text-xs">
                {errorOf("tracks")}
              </p>
            )}
            <p className="text-subtle text-xs">
              A song that&apos;s already on another release can&apos;t be added twice (its plays
              point at that one).
            </p>
          </fieldset>

          {result && !(result.status === "error" && serverField) && <DevResult result={result} />}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" aria-disabled={pending} className={disabledLook}>
              {pending ? "Adding…" : "Add release"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setPreview(null);
                setDetails(null);
                setResult(null);
                requestAnimationFrame(() => document.getElementById(`${id}-link`)?.focus());
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
