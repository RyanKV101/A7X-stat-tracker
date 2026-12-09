/** One source of a bank question (#11): shown as a link under the answer. */
export type QuizSource = { title: string; url: string };

/** Separator between sources in `quiz_questions.source`, and between title and URL. */
export const SOURCE_SEPARATOR = " | ";
export const SOURCE_TITLE_SEPARATOR = " — ";

/**
 * `"Title — https://… | Title — https://…"` -> `[{ title, url }]`.
 * Parts without an http(s) URL are skipped, so a typo never renders a broken link.
 * Pure (no server imports), so the dev panel's client forms can use it too (#35).
 */
export function parseSources(source: string | null): QuizSource[] {
  if (!source) return [];
  return source.split(SOURCE_SEPARATOR).flatMap((part) => {
    const match = /^(.*?)\s+—\s+(https?:\/\/\S+)$/.exec(part.trim());
    return match ? [{ title: match[1], url: match[2] }] : [];
  });
}

/** The reverse of `parseSources`: how sources are stored. */
export function formatSources(sources: readonly QuizSource[]): string {
  return sources.map((s) => `${s.title}${SOURCE_TITLE_SEPARATOR}${s.url}`).join(SOURCE_SEPARATOR);
}
