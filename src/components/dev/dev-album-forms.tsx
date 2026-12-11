"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { updateAlbum, updateSong } from "@/app/dev/content-actions";
import { EditIcon } from "@/components/icons";
import { AlbumCover } from "@/components/songs/album-cover";
import { Badge, Button, Input, Select, Textarea } from "@/components/ui";
import {
  ALBUM_FIELDS,
  albumDraftErrors,
  ALBUM_TYPE_LABELS,
  ALBUM_TYPES,
  COVER_URL_PATTERN,
  SONG_FIELDS,
  songDraftErrors,
  toAlbumDraft,
  toSongDraft,
  type AlbumDraft,
  type AlbumField,
  type DevAlbum,
  type DevSong,
  type SongDraft,
  type SongField,
} from "@/lib/dev/discography";
import { formatDuration } from "@/lib/format";
import { BACKSTORY_MAX, backstoryLength } from "@/lib/song-backstory";
import { songHref } from "@/lib/songs-paths";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

/**
 * Title, type, year, release date (#47) and cover of a release (#35, owner + devs). The slug and
 * Spotify link stay: song filter links and plays depend on them. Covers must be Spotify image
 * links.
 */
export function DevAlbumForm({ album }: { album: DevAlbum }) {
  const id = useId();
  const [draft, setDraft] = useState<AlbumDraft>(toAlbumDraft(album));
  const [errors, setErrors] = useState<Partial<Record<AlbumField, string>>>({});
  const { pending, result, setResult, run } = useDevAction();

  function change(field: AlbumField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (result) setResult(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const found = albumDraftErrors(draft);
    const first = ALBUM_FIELDS.find((f) => found[f]);
    if (first) {
      setErrors(found);
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    run(() => updateAlbum(album.id, draft));
  }

  const serverField =
    result?.status === "error" ? (result.field as AlbumField | undefined) : undefined;
  const errorOf = (field: AlbumField) =>
    errors[field] ??
    (serverField === field && result?.status === "error" ? result.message : undefined);
  const cover = draft.coverUrl.trim();

  return (
    <form onSubmit={submit} noValidate aria-label="Release details" className="flex flex-col gap-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <AlbumCover
          src={COVER_URL_PATTERN.test(cover) ? cover : null}
          album={draft.title || album.title}
          sizes="128px"
          className="size-32 shrink-0"
        />
        <div className="grid flex-1 gap-4 sm:grid-cols-2">
          <Input
            id={`${id}-title`}
            label="Title"
            value={draft.title}
            onChange={(event) => change("title", event.target.value)}
            error={errorOf("title")}
            className="sm:col-span-2"
          />
          <Select
            id={`${id}-albumType`}
            label="Type"
            value={draft.albumType}
            onChange={(event) => change("albumType", event.target.value)}
            options={ALBUM_TYPES.map((t) => ({ value: t, label: ALBUM_TYPE_LABELS[t] }))}
            error={errorOf("albumType")}
          />
          <Input
            id={`${id}-releaseYear`}
            label="Release year"
            inputMode="numeric"
            value={draft.releaseYear}
            onChange={(event) => change("releaseYear", event.target.value)}
            error={errorOf("releaseYear")}
            hint="Sorts the songs page. Songs keep their own year."
          />
          <Input
            id={`${id}-releaseDate`}
            type="date"
            label="Release date"
            value={draft.releaseDate}
            onChange={(event) => change("releaseDate", event.target.value)}
            error={errorOf("releaseDate")}
            hint="The original release day. Studio albums and EPs get an anniversary line on it. Empty = none."
          />
          <Input
            id={`${id}-coverUrl`}
            label="Cover link"
            value={draft.coverUrl}
            onChange={(event) => change("coverUrl", event.target.value)}
            error={errorOf("coverUrl")}
            hint="A Spotify image link (https://i.scdn.co/image/…). Empty = placeholder."
            autoComplete="off"
            spellCheck={false}
            className="sm:col-span-2"
          />
        </div>
      </div>
      {result && !(result.status === "error" && serverField) && <DevResult result={result} />}
      <div>
        <Button type="submit" aria-disabled={pending} className={disabledLook}>
          {pending ? "Saving…" : "Save release"}
        </Button>
      </div>
    </form>
  );
}

/**
 * The songs of a release with an inline edit form per song (#35): title, disc/track, length,
 * year and backstory (#45). One song at a time; the song id, slug and Spotify link never change,
 * so plays and share links keep pointing at it.
 */
export function DevSongList({ songs }: { songs: DevSong[] }) {
  const [editing, setEditing] = useState<number | null>(null);
  // Song whose Edit button gets focus back once its form is gone. Closing after a save happens
  // inside the action's transition, so the button only exists again after that commits.
  const [returnTo, setReturnTo] = useState<number | null>(null);

  useEffect(() => {
    if (editing !== null || returnTo === null) return;
    document.getElementById(`edit-song-${returnTo}`)?.focus();
  }, [editing, returnTo]);

  function close(songId: number) {
    setEditing(null);
    setReturnTo(songId);
  }

  return (
    <ul aria-label="Songs" className="border-border divide-border divide-y rounded-sm border">
      {songs.map((song) => (
        <li key={song.id} className="px-4 py-3">
          {editing === song.id ? (
            <DevSongForm
              key={`${song.id}-${song.panelEditedAt ?? ""}`}
              song={song}
              onDone={() => close(song.id)}
            />
          ) : (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-subtle w-10 shrink-0 tabular-nums">
                {song.discNumber > 1 && `${song.discNumber}.`}
                {song.trackNumber}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="text-foreground">{song.title}</span>
                {song.panelEditedAt && (
                  <Badge variant="gold" className="self-start">
                    Panel
                  </Badge>
                )}
                {song.backstory && <Badge className="self-start">Backstory</Badge>}
              </span>
              <span className="text-muted shrink-0 tabular-nums">
                {formatDuration(song.durationMs)}
              </span>
              <Button
                id={`edit-song-${song.id}`}
                variant="ghost"
                size="sm"
                onClick={() => setEditing(song.id)}
                aria-disabled={editing !== null}
                className={disabledLook}
              >
                <EditIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only sm:not-sr-only">Edit</span>
                <span className="sr-only"> {song.title}</span>
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function DevSongForm({ song, onDone }: { song: DevSong; onDone: () => void }) {
  const id = useId();
  const [draft, setDraft] = useState<SongDraft>(toSongDraft(song));
  const [errors, setErrors] = useState<Partial<Record<SongField, string>>>({});
  const { pending, result, setResult, run } = useDevAction();

  function change(field: SongField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (result) setResult(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const found = songDraftErrors(draft);
    const first = SONG_FIELDS.find((f) => found[f]);
    if (first) {
      setErrors(found);
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    run(
      () => updateSong(song.id, draft),
      () => onDone(),
    );
  }

  const serverField =
    result?.status === "error" ? (result.field as SongField | undefined) : undefined;
  const errorOf = (field: SongField) =>
    errors[field] ??
    (serverField === field && result?.status === "error" ? result.message : undefined);

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={`Edit ${song.title}`}
      className="flex flex-col gap-4 py-2"
      onKeyDown={(event) => {
        // Not from the backstory: Escape there shouldn't throw away a long text.
        const inTextarea = event.target instanceof HTMLTextAreaElement;
        if (event.key === "Escape" && !pending && !inTextarea) onDone();
      }}
    >
      <Input
        id={`${id}-title`}
        label="Title"
        value={draft.title}
        onChange={(event) => change("title", event.target.value)}
        error={errorOf("title")}
        autoFocus
      />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Input
          id={`${id}-discNumber`}
          label="Disc"
          inputMode="numeric"
          value={draft.discNumber}
          onChange={(event) => change("discNumber", event.target.value)}
          error={errorOf("discNumber")}
        />
        <Input
          id={`${id}-trackNumber`}
          label="Track"
          inputMode="numeric"
          value={draft.trackNumber}
          onChange={(event) => change("trackNumber", event.target.value)}
          error={errorOf("trackNumber")}
        />
        <Input
          id={`${id}-duration`}
          label="Length"
          value={draft.duration}
          onChange={(event) => change("duration", event.target.value)}
          error={errorOf("duration")}
          hint="m:ss"
        />
        <Input
          id={`${id}-releaseYear`}
          label="Year"
          inputMode="numeric"
          value={draft.releaseYear}
          onChange={(event) => change("releaseYear", event.target.value)}
          error={errorOf("releaseYear")}
        />
      </div>
      <Textarea
        id={`${id}-backstory`}
        label="Backstory (optional)"
        rows={8}
        value={draft.backstory}
        onChange={(event) => change("backstory", event.target.value)}
        error={errorOf("backstory")}
        hint={`Shown when the song is opened on ${songHref(song.slug)}. Plain text; leave a blank line to start a new paragraph. ${backstoryLength(draft.backstory).toLocaleString("en-GB")} / ${BACKSTORY_MAX.toLocaleString("en-GB")} characters.`}
      />
      {result && !(result.status === "error" && serverField) && <DevResult result={result} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" aria-disabled={pending} className={disabledLook}>
          {pending ? "Saving…" : "Save song"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone} aria-disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
