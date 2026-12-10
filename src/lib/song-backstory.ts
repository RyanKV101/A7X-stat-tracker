/**
 * Song backstories (#45): optional text per song, written by Ryan in `/dev/discography/<id>` and
 * shown when a song is opened on `/songs`. Plain text, a blank line starts a new paragraph.
 * Same rules as `normalize_backstory()` / `dev_update_song` in
 * `supabase/migrations/20261210120000_song_backstory.sql`. Pure, so forms and pages can use it.
 */

export const BACKSTORY_MAX = 2000;

/**
 * Line endings to \n, every paragraph (split on blank lines) trimmed with its whitespace
 * collapsed to single spaces, empty paragraphs dropped, joined by one blank line.
 * Empty -> "" (no backstory).
 */
export function normalizeBackstory(text: string): string {
  return text
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter((part) => part !== "")
    .join("\n\n");
}

/** Characters as Postgres counts them (code points). */
export function backstoryLength(text: string): number {
  return [...normalizeBackstory(text)].length;
}

/** Error message for a backstory draft, or null when it can be saved. */
export function backstoryError(text: string): string | null {
  const clean = normalizeBackstory(text);
  const length = [...clean].length;
  if (length > BACKSTORY_MAX) {
    return `Keep it under ${BACKSTORY_MAX.toLocaleString("en-GB")} characters (it's ${length.toLocaleString("en-GB")} now).`;
  }
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(clean)) {
    return "Remove the special characters from the text.";
  }
  return null;
}

/** A saved backstory as paragraphs. */
export function backstoryParagraphs(backstory: string | null): string[] {
  return backstory ? backstory.split("\n\n").filter((part) => part.trim() !== "") : [];
}
