"use server";

import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { getStaffRole } from "@/lib/dev/access";
import {
  ALBUM_FIELDS,
  albumDraftErrors,
  albumSlugError,
  ALBUM_TYPES,
  parseDuration,
  SONG_FIELDS,
  songDraftErrors,
  spotifyAlbumId,
  type AlbumDraft,
  type AlbumType,
  type SongDraft,
  type SpotifyReleasePreview,
} from "@/lib/dev/discography";
import { devErrorResult, NO_ROLE, SOMETHING_WRONG, type DevActionResult } from "@/lib/dev/errors";
import { readTierDrafts, type TierDraft } from "@/lib/dev/listener-titles";
import { LISTENING_RANGES } from "@/lib/stats/listening-stats";
import {
  firstErrorField,
  normalizeContentText,
  normalizeQuizDraft,
  quizDraftErrors,
  type QuizQuestionDraft,
} from "@/lib/dev/quiz";
import { hasDevPowers } from "@/lib/dev/roles";
import { readSpotifyAlbum, toReleasePreview } from "@/lib/dev/spotify";
import { formatSources } from "@/lib/quiz/sources";
import { LISTENER_TITLES_TAG } from "@/lib/stats/listener-tiers";
import { normalizeBackstory } from "@/lib/song-backstory";
import { createClient } from "@/lib/supabase/server";

/*
 * Content actions of the dev panel (#35): quiz questions, the discography and the listener titles.
 * Owner and devs only (Ryan, 2026-12-08). Each one checks the role first, checks the input with
 * the same pure rules as the form, then calls a dev_* database function, which checks the role
 * and the input again and writes the change + its audit row in one transaction. After a change
 * the public cache of that content is cleared (`updateTag`), so the site shows it without a deploy.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;
type RpcError = { code?: string; message?: string };

const QUIZ_TAG = "quiz-questions";
const SONGS_TAG = "songs";

async function devsOnly(): Promise<boolean> {
  return hasDevPowers(await getStaffRole());
}

async function attempt(
  call: (supabase: Supabase) => Promise<DevActionResult | RpcError>,
  errorOptions?: Parameters<typeof devErrorResult>[1],
): Promise<DevActionResult> {
  try {
    const supabase = await createClient();
    const result = await call(supabase);
    if ("status" in result) return result;
    return devErrorResult(result, errorOptions);
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG;
  }
}

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// Quiz questions ---------------------------------------------------------------------------------

const QUIZ_ERROR_FIELDS: Record<string, string> = {
  "23505": "slug",
  invalid_slug: "slug",
  invalid_question: "question",
  duplicate_question: "question",
  invalid_answers: "answer-0",
  answers_not_distinct: "answer-0",
  correct_not_in_answers: "correct",
  invalid_explanation: "explanation",
  invalid_source: "sources",
};

/** Checks a draft from the browser; returns the normalized draft or the first field error. */
function checkQuizDraft(
  input: QuizQuestionDraft,
  isNew: boolean,
): { draft: QuizQuestionDraft } | { error: DevActionResult } {
  if (
    !input ||
    !Array.isArray(input.answers) ||
    input.answers.length !== 4 ||
    !Array.isArray(input.sources) ||
    [input.slug, input.question, input.explanation, ...input.answers].some(
      (v) => typeof v !== "string",
    ) ||
    input.sources.some((s) => typeof s?.title !== "string" || typeof s?.url !== "string")
  ) {
    return { error: SOMETHING_WRONG };
  }
  const draft = normalizeQuizDraft(input);
  const errors = quizDraftErrors(draft, { isNew });
  const field = firstErrorField(errors);
  if (field) return { error: { status: "error", field, message: errors[field] ?? "" } };
  return { draft };
}

function quizArgs(draft: QuizQuestionDraft) {
  return {
    p_category: draft.category,
    p_difficulty: draft.difficulty,
    p_question: draft.question,
    p_answers: [...draft.answers],
    p_correct: draft.answers[draft.correct],
    p_explanation: draft.explanation,
    p_source: formatSources(draft.sources),
  };
}

export async function createQuizQuestion(input: QuizQuestionDraft): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  const checked = checkQuizDraft(input, true);
  if ("error" in checked) return checked.error;
  const { draft } = checked;

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_create_quiz_question", {
        p_slug: draft.slug,
        ...quizArgs(draft),
      });
      if (error) return error;
      updateTag(QUIZ_TAG);
      return { status: "ok", message: "Question added. It's in the quiz now.", id: data };
    },
    {
      fields: QUIZ_ERROR_FIELDS,
      overrides: { "23505": "Another question already uses this slug." },
    },
  );
}

export async function updateQuizQuestion(
  id: number,
  input: QuizQuestionDraft,
): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isId(id)) return SOMETHING_WRONG;
  const checked = checkQuizDraft(input, false);
  if ("error" in checked) return checked.error;
  const { draft } = checked;

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_update_quiz_question", {
        p_id: id,
        ...quizArgs(draft),
      });
      if (error) return error;
      if (!data) return { status: "ok", message: "Nothing changed." };
      updateTag(QUIZ_TAG);
      return { status: "ok", message: "Question saved." };
    },
    { fields: QUIZ_ERROR_FIELDS },
  );
}

/** Takes a question out of the quiz (its answers stay counted) or puts it back. */
export async function setQuizQuestionActive(id: number, active: boolean): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isId(id) || typeof active !== "boolean") return SOMETHING_WRONG;

  return attempt(async (supabase) => {
    const { data, error } = await supabase.rpc("dev_set_quiz_question_active", {
      p_id: id,
      p_active: active,
    });
    if (error) return error;
    if (data) updateTag(QUIZ_TAG);
    return {
      status: "ok",
      message: !data
        ? active
          ? "This question was already in the quiz."
          : "This question was already out of the quiz."
        : active
          ? "Question is back in the quiz."
          : "Question taken out of the quiz.",
    };
  });
}

// Discography ------------------------------------------------------------------------------------

function isAlbumType(value: unknown): value is AlbumType {
  return typeof value === "string" && (ALBUM_TYPES as readonly string[]).includes(value);
}

export async function updateAlbum(id: number, input: AlbumDraft): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (
    !isId(id) ||
    typeof input?.title !== "string" ||
    typeof input.releaseYear !== "string" ||
    typeof input.releaseDate !== "string" ||
    typeof input.coverUrl !== "string" ||
    !isAlbumType(input.albumType)
  ) {
    return SOMETHING_WRONG;
  }
  const errors = albumDraftErrors(input);
  const field = ALBUM_FIELDS.find((f) => errors[f]);
  if (field) return { status: "error", field, message: errors[field] ?? "" };

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_update_album", {
        p_id: id,
        p_title: normalizeContentText(input.title),
        p_album_type: input.albumType,
        p_release_year: Number(input.releaseYear.trim()),
        p_release_date: input.releaseDate.trim() || null,
        p_cover_url: input.coverUrl.trim() || null,
      });
      if (error) return error;
      if (!data) return { status: "ok", message: "Nothing changed." };
      updateTag(SONGS_TAG);
      return { status: "ok", message: "Release saved." };
    },
    {
      fields: {
        invalid_title: "title",
        invalid_album_type: "albumType",
        invalid_year: "releaseYear",
        invalid_release_date: "releaseDate",
        invalid_cover_url: "coverUrl",
      },
    },
  );
}

export async function updateSong(id: number, input: SongDraft): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (!isId(id) || !input || SONG_FIELDS.some((k) => typeof input[k] !== "string")) {
    return SOMETHING_WRONG;
  }
  const errors = songDraftErrors(input);
  const field = SONG_FIELDS.find((f) => errors[f]);
  if (field) return { status: "error", field, message: errors[field] ?? "" };

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_update_song", {
        p_id: id,
        p_title: normalizeContentText(input.title),
        p_disc: Number(input.discNumber.trim()),
        p_track: Number(input.trackNumber.trim()),
        p_duration_ms: parseDuration(input.duration) ?? 0,
        p_release_year: Number(input.releaseYear.trim()),
        p_backstory: normalizeBackstory(input.backstory) || null,
      });
      if (error) return error;
      if (!data) return { status: "ok", message: "Nothing changed." };
      updateTag(SONGS_TAG);
      return { status: "ok", message: "Song saved." };
    },
    {
      fields: {
        "23505": "trackNumber",
        invalid_title: "title",
        invalid_position: "trackNumber",
        invalid_duration: "duration",
        invalid_year: "releaseYear",
        invalid_backstory: "backstory",
      },
      overrides: { "23505": "Another song on this release already has this disc and track." },
    },
  );
}

export type SpotifyPreviewResult =
  { status: "ok"; preview: SpotifyReleasePreview } | { status: "error"; message: string };

/** Reads a Spotify album for review. Nothing is saved yet. */
export async function previewSpotifyRelease(link: string): Promise<SpotifyPreviewResult> {
  if (!(await devsOnly())) return NO_ROLE as SpotifyPreviewResult;
  const albumId = typeof link === "string" ? spotifyAlbumId(link) : null;
  if (!albumId) {
    return {
      status: "error",
      message: "Paste a Spotify album link, like https://open.spotify.com/album/…",
    };
  }

  try {
    const read = await readSpotifyAlbum(albumId);
    if (read.status === "not-configured") {
      return {
        status: "error",
        message:
          "Spotify isn't set up on this server: add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to its environment variables.",
      };
    }
    if (read.status === "not-found") {
      return { status: "error", message: "Spotify has no album with this link." };
    }
    if (read.status !== "ok") {
      return { status: "error", message: "Spotify didn't answer. Please try again in a moment." };
    }

    const supabase = await createClient();
    const [albums, songs] = await Promise.all([
      supabase.from("albums").select("slug, title, spotify_uri"),
      supabase
        .from("songs")
        .select("spotify_uri, album:albums!inner(title)")
        .in(
          "spotify_uri",
          read.album.tracks.items.map((t) => t.uri),
        ),
    ]);
    if (albums.error || songs.error) return SOMETHING_WRONG as SpotifyPreviewResult;
    const existingAlbum = albums.data.find((a) => a.spotify_uri === read.album.uri);
    if (existingAlbum) {
      return {
        status: "error",
        message: `This album is already in the discography as “${existingAlbum.title}”.`,
      };
    }
    const existingSongs = new Map(
      songs.data.flatMap((s) => (s.spotify_uri ? [[s.spotify_uri, s.album.title] as const] : [])),
    );
    return {
      status: "ok",
      preview: toReleasePreview(
        read.album,
        existingSongs,
        albums.data.map((a) => a.slug),
      ),
    };
  } catch (error) {
    unstable_rethrow(error);
    return SOMETHING_WRONG as SpotifyPreviewResult;
  }
}

export type NewReleaseInput = {
  /** The album id or link that was previewed; the server reads Spotify again. */
  spotifyLink: string;
  slug: string;
  title: string;
  albumType: AlbumType;
  releaseYear: string;
  /** Spotify track URIs to add. */
  tracks: string[];
};

/**
 * Adds a release from Spotify. The album is read again on the server (the browser only says which
 * tracks to take and how to name the release), so track data can't be made up in the browser.
 */
export async function createRelease(input: NewReleaseInput): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  const albumId = typeof input?.spotifyLink === "string" ? spotifyAlbumId(input.spotifyLink) : null;
  if (
    !albumId ||
    typeof input.slug !== "string" ||
    typeof input.title !== "string" ||
    typeof input.releaseYear !== "string" ||
    !isAlbumType(input.albumType) ||
    !Array.isArray(input.tracks) ||
    input.tracks.some((t) => typeof t !== "string")
  ) {
    return SOMETHING_WRONG;
  }
  const slug = input.slug.trim().toLowerCase();
  const slugError = albumSlugError(slug, []);
  if (slugError) return { status: "error", field: "slug", message: slugError };
  const errors = albumDraftErrors({
    title: input.title,
    albumType: input.albumType,
    releaseYear: input.releaseYear,
    releaseDate: "",
    coverUrl: "",
  });
  const field = (["title", "albumType", "releaseYear"] as const).find((f) => errors[f]);
  if (field) return { status: "error", field, message: errors[field] ?? "" };
  if (input.tracks.length === 0) {
    return { status: "error", field: "tracks", message: "Pick at least one song to add." };
  }

  const read = await readSpotifyAlbum(albumId);
  if (read.status !== "ok") {
    return { status: "error", message: "Spotify didn't answer. Please try again in a moment." };
  }
  const preview = toReleasePreview(read.album, new Map(), []);
  const picked = new Set(input.tracks);
  const year = Number(input.releaseYear.trim());
  const songs = preview.tracks
    .filter((t) => picked.has(t.spotifyUri))
    .map((t) => ({
      title: t.title,
      discNumber: t.discNumber,
      trackNumber: t.trackNumber,
      durationMs: t.durationMs,
      releaseYear: year,
      spotifyUri: t.spotifyUri,
    }));
  if (songs.length !== picked.size) {
    return {
      status: "error",
      message: "The album changed on Spotify in the meantime. Load it again and check the songs.",
    };
  }

  return attempt(
    async (supabase) => {
      const { data, error } = await supabase.rpc("dev_create_release", {
        p_album: {
          slug,
          title: normalizeContentText(input.title),
          albumType: input.albumType,
          releaseYear: year,
          coverUrl: preview.coverUrl,
          spotifyUri: preview.spotifyUri,
        },
        p_songs: songs,
      });
      if (error) return error;
      updateTag(SONGS_TAG);
      return {
        status: "ok",
        message: `${normalizeContentText(input.title)} added with ${songs.length} ${songs.length === 1 ? "song" : "songs"}.`,
        id: data,
      };
    },
    {
      fields: { invalid_slug: "slug", invalid_title: "title", invalid_year: "releaseYear" },
      overrides: {
        "23505":
          "This slug, the album or one of its songs is already in the discography. Load the album again to see which.",
      },
    },
  );
}

// Listener titles ------------------------------------------------------------------------------

/**
 * Saves the whole ladder (#38): tiers in order, lowest first; saved tiers left out are removed
 * (their special titles move to the nearest tier, see `dev_save_listener_titles`).
 */
export async function saveListenerTitles(drafts: TierDraft[]): Promise<DevActionResult> {
  if (!(await devsOnly())) return NO_ROLE;
  if (
    !Array.isArray(drafts) ||
    drafts.length > 50 ||
    drafts.some(
      (d) =>
        !d ||
        typeof d.key !== "string" ||
        !(d.id === null || isId(d.id)) ||
        typeof d.name !== "string" ||
        typeof d.emblem !== "string" ||
        !d.minutes ||
        LISTENING_RANGES.some((range) => typeof d.minutes[range] !== "string"),
    )
  ) {
    return SOMETHING_WRONG;
  }
  const read = readTierDrafts(drafts);
  if (read.errors) {
    const [field, message] = Object.entries(read.errors)[0] ?? [];
    return { status: "error", field, message: message ?? "" };
  }

  return attempt(async (supabase) => {
    const { data, error } = await supabase.rpc("dev_save_listener_titles", {
      p_tiers: read.tiers.map((t) => ({
        id: t.id,
        name: t.name,
        emblem: t.emblem,
        month: t.thresholds.month,
        halfYear: t.thresholds["half-year"],
        year: t.thresholds.year,
        lifetime: t.thresholds.lifetime,
      })),
    });
    if (error) return error;
    const result = data as { changed?: boolean; moved?: number } | null;
    if (!result?.changed) return { status: "ok", message: "Nothing changed." };
    updateTag(LISTENER_TITLES_TAG);
    const moved = result.moved ?? 0;
    return {
      status: "ok",
      message:
        "Listener titles saved. Profiles and stats use them now." +
        (moved > 0
          ? ` ${moved} special ${moved === 1 ? "title" : "titles"} moved to another tier.`
          : ""),
    };
  });
}
