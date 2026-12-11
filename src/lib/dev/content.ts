import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { toListenerTiers, type ListenerTierConfig } from "@/lib/stats/listener-title";
import { createClient } from "@/lib/supabase/server";

import type { DevAlbum, DevSong } from "./discography";
import type { DevQuizQuestion } from "./quiz";

/*
 * Loaders of the dev panel's content pages (#35). They read per request (not from the public
 * caches), so the panel always shows what's in the database right now. Null = couldn't load.
 * Read cookies, so render callers inside <Suspense>.
 */

type QuizRow = {
  id: number;
  slug: string;
  category: DevQuizQuestion["category"];
  difficulty: DevQuizQuestion["difficulty"];
  question: string;
  answers: string[];
  correct_answer: string;
  explanation: string | null;
  source: string | null;
  is_active: boolean;
  panel_edited_at: string | null;
};

function toDevQuizQuestion(row: QuizRow): DevQuizQuestion {
  return {
    id: row.id,
    slug: row.slug,
    category: row.category,
    difficulty: row.difficulty,
    question: row.question,
    answers: row.answers,
    correctAnswer: row.correct_answer,
    explanation: row.explanation,
    source: row.source,
    isActive: row.is_active,
    panelEditedAt: row.panel_edited_at,
  };
}

/** Every bank question, inactive ones too (only devs may call `dev_list_quiz_questions`). */
export const listDevQuizQuestions = cache(async (): Promise<DevQuizQuestion[] | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("dev_list_quiz_questions");
    if (error || !Array.isArray(data)) return null;
    return (data as QuizRow[]).map(toDevQuizQuestion);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});

type AlbumRow = {
  id: number;
  slug: string;
  title: string;
  album_type: DevAlbum["albumType"];
  release_year: number;
  release_date: string | null;
  cover_url: string | null;
  spotify_uri: string | null;
  panel_edited_at: string | null;
  songs: { count: number }[];
};

function toDevAlbum(row: AlbumRow): DevAlbum {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    albumType: row.album_type,
    releaseYear: row.release_year,
    releaseDate: row.release_date,
    coverUrl: row.cover_url,
    spotifyUri: row.spotify_uri,
    panelEditedAt: row.panel_edited_at,
    songCount: row.songs[0]?.count ?? 0,
  };
}

const ALBUM_COLUMNS =
  "id, slug, title, album_type, release_year, release_date, cover_url, spotify_uri, panel_edited_at, songs(count)";

/** Every release with its song count, in discography order (year, then id). */
export const listDevAlbums = cache(async (): Promise<DevAlbum[] | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("albums")
      .select(ALBUM_COLUMNS)
      .order("release_year")
      .order("id");
    if (error) return null;
    return (data as unknown as AlbumRow[]).map(toDevAlbum);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});

export type DevAlbumDetails =
  | { status: "ok"; album: DevAlbum; songs: DevSong[] }
  | { status: "not-found" }
  | { status: "error" };

/** One release with its songs in disc/track order. */
export const getDevAlbum = cache(async (id: number): Promise<DevAlbumDetails> => {
  try {
    const supabase = await createClient();
    const [album, songs] = await Promise.all([
      supabase.from("albums").select(ALBUM_COLUMNS).eq("id", id).maybeSingle(),
      supabase
        .from("songs")
        .select(
          "id, slug, title, disc_number, track_number, duration_ms, release_year, spotify_uri, panel_edited_at, backstory",
        )
        .eq("album_id", id)
        .order("disc_number")
        .order("track_number"),
    ]);
    if (album.error || songs.error) return { status: "error" };
    if (!album.data) return { status: "not-found" };
    return {
      status: "ok",
      album: toDevAlbum(album.data as unknown as AlbumRow),
      songs: songs.data.map((s) => ({
        id: s.id,
        slug: s.slug,
        title: s.title,
        discNumber: s.disc_number,
        trackNumber: s.track_number,
        durationMs: s.duration_ms,
        releaseYear: s.release_year,
        spotifyUri: s.spotify_uri,
        panelEditedAt: s.panel_edited_at,
        backstory: s.backstory,
      })),
    };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error" };
  }
});

export type DevListenerTiers = {
  tiers: ListenerTierConfig[];
  /** Last change from the panel, if any. */
  updatedAt: string | null;
  /** Special titles (#34) per tier id, so removing a tier can say what happens to them. */
  specialCounts: Record<number, number>;
};

/** The listener titles as stored (not the public cache), for the titles page. */
export const getDevListenerTiers = cache(async (): Promise<DevListenerTiers | null> => {
  try {
    const supabase = await createClient();
    const [{ data, error }, specials] = await Promise.all([
      supabase
        .from("listener_title_tiers")
        .select(
          "id, level, name, emblem, min_month, min_half_year, min_year, min_lifetime, updated_by, updated_at",
        )
        .order("level"),
      supabase.from("profile_title_overrides").select("tier_id"),
    ]);
    if (error || specials.error) {
      console.error("[dev titles] couldn't read the titles:", error ?? specials.error);
      return null;
    }
    const tiers = toListenerTiers(data);
    if (!tiers) {
      console.error("[dev titles] rows don't make a valid ladder:", JSON.stringify(data));
      return null;
    }
    const specialCounts: Record<number, number> = {};
    for (const row of specials.data) {
      specialCounts[row.tier_id] = (specialCounts[row.tier_id] ?? 0) + 1;
    }
    const edited = data.filter((row) => row.updated_by !== null).map((row) => row.updated_at);
    return { tiers, updatedAt: edited.sort().at(-1) ?? null, specialCounts };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[dev titles] loading failed:", error);
    return null;
  }
});
