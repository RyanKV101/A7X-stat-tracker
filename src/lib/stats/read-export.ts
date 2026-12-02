import {
  classifyHistoryFileName,
  classifyHistoryJson,
  type CollectedHistory,
  HistoryCollector,
  type SongMatcher,
} from "./spotify-history";
import { listZipEntries, looksLikeZip, readZipEntryText, ZipError } from "./zip";

/**
 * Reads a picked Spotify export in the browser (#20): the ZIP Spotify sends
 * (`my_spotify_data.zip`) and/or loose `Streaming_History_Audio_*.json` files. Nothing is
 * uploaded here; the result only holds the Avenged Sevenfold plays (see `HistoryCollector`).
 */

export type ReadProgress = { done: number; total: number; current: string | null };

export type ReadExportResult =
  | { status: "ok"; history: CollectedHistory; filesRead: number }
  | { status: "error"; message: string };

/** A single JSON file over this size is almost certainly not a streaming history file. */
export const MAX_JSON_FILE_BYTES = 200 * 1024 * 1024;

export const READ_ERRORS = {
  noFiles: "Pick your Spotify export: the ZIP file or the Streaming_History_Audio JSON files.",
  wrongType:
    "That's not a ZIP or JSON file. Pick the ZIP Spotify sent you, or the JSON files in it.",
  basic:
    "This is Spotify's regular “Account data” (only the last year, without song IDs). We need the “Extended streaming history”: request that one on Spotify's privacy page.",
  noHistory:
    "We couldn't find any streaming history in this file. Look for files named Streaming_History_Audio_….json (in the “Spotify Extended Streaming History” folder of the ZIP).",
  brokenZip: "This ZIP file couldn't be opened. Download it from Spotify again and retry.",
  brokenJson: (name: string) =>
    `${name} isn't a valid streaming history file. Download your export from Spotify again and retry.`,
  tooLarge: (name: string) => `${name} is too large to be a streaming history file.`,
} as const;

type Source = { name: string; read: () => Promise<string> };

function baseName(path: string): string {
  return path.split("/").pop() ?? path;
}

function isJsonName(name: string): boolean {
  return name.toLowerCase().endsWith(".json");
}

/** Gives the browser a moment to paint the progress between files. */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function readSpotifyExport(
  files: File[],
  matchSong: SongMatcher,
  onProgress?: (progress: ReadProgress) => void,
): Promise<ReadExportResult> {
  if (files.length === 0) return { status: "error", message: READ_ERRORS.noFiles };

  const sources: Source[] = [];
  let sawBasic = false;

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".zip") || (!isJsonName(lower) && (await looksLikeZip(file)))) {
      let entries;
      try {
        entries = await listZipEntries(file);
      } catch (error) {
        if (error instanceof ZipError) return { status: "error", message: READ_ERRORS.brokenZip };
        throw error;
      }
      for (const entry of entries) {
        const kind = classifyHistoryFileName(entry.name);
        if (kind === "basic") sawBasic = true;
        if (kind !== "extended") continue;
        sources.push({ name: baseName(entry.name), read: () => readZipEntryText(file, entry) });
      }
    } else if (isJsonName(lower)) {
      const kind = classifyHistoryFileName(file.name);
      if (kind === "video") continue;
      if (file.size > MAX_JSON_FILE_BYTES) {
        return { status: "error", message: READ_ERRORS.tooLarge(file.name) };
      }
      sources.push({ name: file.name, read: () => file.text() });
    } else {
      return { status: "error", message: READ_ERRORS.wrongType };
    }
  }

  if (sources.length === 0) {
    return { status: "error", message: sawBasic ? READ_ERRORS.basic : READ_ERRORS.noHistory };
  }

  // Oldest file first (Spotify names them by year range), so progress reads naturally.
  sources.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

  const collector = new HistoryCollector(matchSong);
  let filesRead = 0;

  for (const [index, source] of sources.entries()) {
    onProgress?.({ done: index, total: sources.length, current: source.name });
    await yieldToBrowser();

    let json: unknown;
    try {
      json = JSON.parse(await source.read());
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZipError || error instanceof TypeError) {
        return { status: "error", message: READ_ERRORS.brokenJson(source.name) };
      }
      throw error;
    }

    const kind = classifyHistoryJson(json);
    if (kind === "basic") {
      sawBasic = true;
      continue;
    }
    if (kind !== "extended" || !Array.isArray(json)) {
      return { status: "error", message: READ_ERRORS.brokenJson(source.name) };
    }
    collector.addEntries(json);
    filesRead++;
  }

  onProgress?.({ done: sources.length, total: sources.length, current: null });

  if (filesRead === 0) {
    return { status: "error", message: sawBasic ? READ_ERRORS.basic : READ_ERRORS.noHistory };
  }
  return { status: "ok", history: collector.result(), filesRead };
}
