import { formatDuration } from "@/lib/format";
import { normalizeSearchText } from "@/lib/song-filters";
import type { SongListItem } from "@/lib/songs";
import type { Database } from "@/types/database.types";

/**
 * Quiz questions generated on the fly from the songs and albums tables (#12),
 * so the quiz never runs out. Nothing is stored: a generated question has no
 * `quiz_questions` row (`quiz_attempts.question_id` stays null for it).
 *
 * Pure module (no server imports), so it works on the server and the client.
 * Feed it `getSongs()`; pass `random` for repeatable output in tests.
 */

export type QuizDifficulty = Database["public"]["Enums"]["quiz_difficulty"];
export type QuizCategory = Database["public"]["Enums"]["quiz_category"];

export type GeneratedQuestion = {
  /** Stable per subject, e.g. `gen-album-of-song-42`: same key = same question. */
  key: string;
  template: GeneratedTemplateId;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  question: string;
  /** 4 distinct answers in random order, `correctAnswer` among them. */
  answers: string[];
  correctAnswer: string;
  explanation: string;
};

type Song = SongListItem;
type Album = SongListItem["album"];
type Random = () => number;

type QuizData = {
  songs: Song[];
  albums: Album[];
  /** Songs per album id, in disc + track order. */
  songsByAlbum: Map<number, Song[]>;
  /** Normalized titles that appear on more than one release. */
  sharedTitles: Set<string>;
};

type Draft = Pick<GeneratedQuestion, "question" | "correctAnswer" | "explanation"> & {
  wrongAnswers: string[];
};

type Template<Subject, Id extends string = string> = {
  id: Id;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  /** Every subject this template can ask about (always enough real wrong answers). */
  subjects: (data: QuizData) => Subject[];
  /** Makes the question key; unique per subject within the template. */
  subjectKey: (subject: Subject) => string | number;
  build: (subject: Subject, data: QuizData, random: Random) => Draft;
};

/** `templateFor<Song>()({ id: "x", ... })` keeps the id as a literal type (for `GeneratedTemplateId`). */
function templateFor<Subject>() {
  return <const Id extends string>(template: Template<Subject, Id>) => template;
}

const ANSWER_COUNT = 4;
const WRONG_COUNT = ANSWER_COUNT - 1;

const norm = normalizeSearchText;

/** A song named after its own release ("Nightmare" on Nightmare) gives the answer away. */
function isTitleTrack(song: Song): boolean {
  return norm(song.title) === norm(song.album.title);
}

/** On one release only, so "which album is it on" has exactly one right answer. */
function isUniqueTitle(song: Song, data: QuizData): boolean {
  return !data.sharedTitles.has(norm(song.title));
}

/** Usable in "which album / which song" questions: unique title, not a title track. */
function isQuizzable(song: Song, data: QuizData): boolean {
  return isUniqueTitle(song, data) && !isTitleTrack(song);
}

function quizzableSongs(album: Album, data: QuizData): Song[] {
  return (data.songsByAlbum.get(album.id) ?? []).filter((song) => isQuizzable(song, data));
}

/** Adds a full stop unless the text already ends in one ("Life Is But a Dream..."). */
function endSentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function quote(title: string): string {
  return `“${title}”`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

/** `count` distinct random items, without changing `items`. */
function pick<T>(items: readonly T[], count: number, random: Random): T[] {
  return shuffle(items, random).slice(0, count);
}

/** Fisher-Yates on a copy. */
function shuffle<T>(items: readonly T[], random: Random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uniqueValues<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function otherReleaseYears(album: Album, data: QuizData): number[] {
  return uniqueValues(data.albums.map((other) => other.releaseYear)).filter(
    (year) => year !== album.releaseYear,
  );
}

/** Albums with enough songs for 1 right + 3 wrong answers from the same album. */
function albumsWithFullTracklist(data: QuizData): Album[] {
  return data.albums.filter(
    (album) => (data.songsByAlbum.get(album.id)?.length ?? 0) >= ANSWER_COUNT,
  );
}

const albumOfSong = templateFor<Song>()({
  id: "album-of-song",
  category: "songs",
  difficulty: "easy",
  subjects: (data) =>
    data.albums.length >= ANSWER_COUNT ? data.songs.filter((song) => isQuizzable(song, data)) : [],
  subjectKey: (song) => song.id,
  build: (song, data, random) => ({
    question: `Which album is ${quote(song.title)} on?`,
    correctAnswer: song.album.title,
    wrongAnswers: pick(
      data.albums.filter((album) => album.id !== song.album.id).map((album) => album.title),
      WRONG_COUNT,
      random,
    ),
    explanation: `${quote(song.title)} is track ${song.trackNumber} on ${song.album.title} (${song.album.releaseYear}).`,
  }),
});

const songOnAlbum = templateFor<Song>()({
  id: "song-on-album",
  category: "albums",
  difficulty: "easy",
  subjects: (data) =>
    data.albums.filter((album) => quizzableSongs(album, data).length > 0).length >= ANSWER_COUNT
      ? data.songs.filter((song) => isQuizzable(song, data))
      : [],
  subjectKey: (song) => song.id,
  build: (song, data, random) => {
    // One wrong song from each of 3 other albums, so the answers aren't all from one record.
    const otherAlbums = pick(
      data.albums.filter(
        (album) => album.id !== song.album.id && quizzableSongs(album, data).length > 0,
      ),
      WRONG_COUNT,
      random,
    );
    return {
      question: `Which of these songs is on ${song.album.title}?`,
      correctAnswer: song.title,
      wrongAnswers: otherAlbums.map(
        (album) => pick(quizzableSongs(album, data), 1, random)[0].title,
      ),
      explanation: `${quote(song.title)} is track ${song.trackNumber} on ${song.album.title} (${song.album.releaseYear}).`,
    };
  },
});

const albumReleaseYear = templateFor<Album>()({
  id: "album-release-year",
  category: "albums",
  difficulty: "medium",
  subjects: (data) =>
    data.albums.filter((album) => otherReleaseYears(album, data).length >= WRONG_COUNT),
  subjectKey: (album) => album.id,
  build: (album, data, random) => ({
    question: `In which year was ${album.title} released?`,
    correctAnswer: String(album.releaseYear),
    // Wrong years are release years of other records, so every option is a real A7X year.
    wrongAnswers: pick(otherReleaseYears(album, data).map(String), WRONG_COUNT, random),
    explanation: `${album.title} came out in ${album.releaseYear}.`,
  }),
});

const openingTrack = templateFor<Album>()({
  id: "opening-track",
  category: "albums",
  difficulty: "medium",
  subjects: (data) =>
    albumsWithFullTracklist(data).filter((album) => {
      const opener = data.songsByAlbum.get(album.id)![0];
      return opener.trackNumber === 1 && opener.discNumber === 1 && !isTitleTrack(opener);
    }),
  subjectKey: (album) => album.id,
  build: (album, data, random) => {
    const [opener, ...rest] = data.songsByAlbum.get(album.id)!;
    return {
      question: `Which song opens ${album.title}?`,
      correctAnswer: opener.title,
      wrongAnswers: pick(
        rest.map((song) => song.title),
        WRONG_COUNT,
        random,
      ),
      explanation: `${album.title} (${album.releaseYear}) opens with ${quote(opener.title)}.`,
    };
  },
});

const notOnAlbum = templateFor<{ album: Album; outsider: Song }>()({
  id: "not-on-album",
  category: "albums",
  difficulty: "medium",
  // Every album with 3+ usable songs, paired with every usable song from another album.
  subjects: (data) =>
    data.albums
      .filter((album) => quizzableSongs(album, data).length >= WRONG_COUNT)
      .flatMap((album) =>
        data.songs
          .filter((song) => song.album.id !== album.id && isQuizzable(song, data))
          .map((outsider) => ({ album, outsider })),
      ),
  subjectKey: ({ album, outsider }) => `${album.id}-${outsider.id}`,
  build: ({ album, outsider }, data, random) => ({
    question: `Which of these songs is NOT on ${album.title}?`,
    correctAnswer: outsider.title,
    wrongAnswers: pick(
      quizzableSongs(album, data).map((song) => song.title),
      WRONG_COUNT,
      random,
    ),
    explanation: endSentence(
      `${quote(outsider.title)} is on ${outsider.album.title} (${outsider.album.releaseYear}), not on ${album.title}`,
    ),
  }),
});

const trackNumber = templateFor<Song>()({
  id: "track-number",
  category: "songs",
  difficulty: "hard",
  subjects: (data) => {
    const albumIds = new Set(
      albumsWithFullTracklist(data)
        // Track numbers restart per disc, so only single-disc releases are unambiguous.
        .filter((album) => data.songsByAlbum.get(album.id)!.every((song) => song.discNumber === 1))
        .map((album) => album.id),
    );
    return data.songs.filter((song) => albumIds.has(song.album.id));
  },
  subjectKey: (song) => song.id,
  build: (song, data, random) => ({
    question: `Which track number is ${quote(song.title)} on ${song.album.title}?`,
    correctAnswer: String(song.trackNumber),
    // Other track numbers that exist on the same album.
    wrongAnswers: pick(
      data.songsByAlbum
        .get(song.album.id)!
        .filter((other) => other.trackNumber !== song.trackNumber)
        .map((other) => String(other.trackNumber)),
      WRONG_COUNT,
      random,
    ),
    explanation: `${quote(song.title)} is the ${ordinal(song.trackNumber)} track on ${song.album.title} (${song.album.releaseYear}).`,
  }),
});

const longestSong = templateFor<Album>()({
  id: "longest-song",
  category: "albums",
  difficulty: "hard",
  subjects: (data) =>
    albumsWithFullTracklist(data).filter((album) => {
      // Only when one song is clearly the longest (at least a second ahead).
      const [first, second] = data.songsByAlbum
        .get(album.id)!
        .map((song) => song.durationMs)
        .sort((a, b) => b - a);
      return first - second >= 1000;
    }),
  subjectKey: (album) => album.id,
  build: (album, data, random) => {
    const songs = data.songsByAlbum.get(album.id)!;
    const longest = songs.reduce((a, b) => (b.durationMs > a.durationMs ? b : a));
    return {
      question: `Which is the longest song on ${album.title}?`,
      correctAnswer: longest.title,
      wrongAnswers: pick(
        songs.filter((song) => song.id !== longest.id).map((song) => song.title),
        WRONG_COUNT,
        random,
      ),
      explanation: `${quote(longest.title)} is the longest song on ${album.title} at ${formatDuration(longest.durationMs)}.`,
    };
  },
});

type Candidate = { key: string; build: (random: Random) => Draft };

/** Hides the subject type, so templates about songs and about albums fit in one list. */
function erase<Subject, Id extends string>(template: Template<Subject, Id>) {
  return {
    id: template.id,
    category: template.category,
    difficulty: template.difficulty,
    candidates: (data: QuizData): Candidate[] =>
      template.subjects(data).map((subject) => ({
        key: `gen-${template.id}-${template.subjectKey(subject)}`,
        build: (random) => template.build(subject, data, random),
      })),
  };
}

const TEMPLATES = [
  erase(albumOfSong),
  erase(songOnAlbum),
  erase(albumReleaseYear),
  erase(openingTrack),
  erase(notOnAlbum),
  erase(trackNumber),
  erase(longestSong),
];

export type GeneratedTemplateId = (typeof TEMPLATES)[number]["id"];

/** Template overview (id, category, difficulty), e.g. for docs or a debug view. */
export const GENERATED_TEMPLATES: ReadonlyArray<{
  id: GeneratedTemplateId;
  category: QuizCategory;
  difficulty: QuizDifficulty;
}> = TEMPLATES.map(({ id, category, difficulty }) => ({ id, category, difficulty }));

function toQuizData(songs: Song[]): QuizData {
  const songsByAlbum = new Map<number, Song[]>();
  const albums = new Map<number, Album>();
  const releasesPerTitle = new Map<string, Set<number>>();

  for (const song of songs) {
    albums.set(song.album.id, song.album);
    songsByAlbum.set(song.album.id, [...(songsByAlbum.get(song.album.id) ?? []), song]);
    const title = norm(song.title);
    releasesPerTitle.set(title, (releasesPerTitle.get(title) ?? new Set()).add(song.album.id));
  }
  for (const list of songsByAlbum.values()) {
    list.sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber);
  }

  return {
    songs,
    albums: [...albums.values()],
    songsByAlbum,
    sharedTitles: new Set(
      [...releasesPerTitle].filter(([, albumIds]) => albumIds.size > 1).map(([title]) => title),
    ),
  };
}

type TemplateCandidate = Candidate & { template: (typeof TEMPLATES)[number] };

/** Candidates grouped per template (templates without any are left out). */
function candidatesFor(data: QuizData, difficulty?: QuizDifficulty): TemplateCandidate[][] {
  return TEMPLATES.filter((template) => !difficulty || template.difficulty === difficulty)
    .map((template) => template.candidates(data).map((candidate) => ({ ...candidate, template })))
    .filter((group) => group.length > 0);
}

function finish(
  { template, key, build }: TemplateCandidate,
  random: Random,
): GeneratedQuestion | null {
  const draft = build(random);
  const answers = uniqueValues([draft.correctAnswer, ...draft.wrongAnswers]);
  // Should not happen (subjects() guarantees enough options), but never show a broken question.
  if (answers.length !== ANSWER_COUNT) return null;

  return {
    key,
    template: template.id,
    category: template.category,
    difficulty: template.difficulty,
    question: draft.question,
    answers: shuffle(answers, random),
    correctAnswer: draft.correctAnswer,
    explanation: draft.explanation,
  };
}

export type GenerateOptions = {
  /** Only templates of this difficulty; omit for all ("mixed"). */
  difficulty?: QuizDifficulty;
  /** Keys already asked this session; they're skipped. */
  exclude?: ReadonlySet<string>;
  /** Defaults to `Math.random`. */
  random?: Random;
};

/**
 * Up to `count` random generated questions with distinct keys, skipping `exclude`.
 * Every template gets an equal chance per question, whatever its pool size.
 * Returns fewer only when the pool for this difficulty is used up.
 */
export function generateQuestions(
  songs: SongListItem[],
  count: number,
  { difficulty, exclude, random = Math.random }: GenerateOptions = {},
): GeneratedQuestion[] {
  const data = toQuizData(songs);
  // Pick a template first, then a subject, so templates with many subjects
  // (every song) don't crowd out the ones with few (every album).
  const pools = candidatesFor(data, difficulty)
    .map((group) => shuffle(group, random).filter((candidate) => !exclude?.has(candidate.key)))
    .filter((pool) => pool.length > 0);
  const questions: GeneratedQuestion[] = [];

  while (questions.length < count && pools.length > 0) {
    const index = Math.floor(random() * pools.length);
    const candidate = pools[index].pop()!;
    if (pools[index].length === 0) pools.splice(index, 1);
    const question = finish(candidate, random);
    if (question) questions.push(question);
  }
  return questions;
}

/** One random generated question, or null when every one has been asked. */
export function generateQuestion(
  songs: SongListItem[],
  options: GenerateOptions = {},
): GeneratedQuestion | null {
  return generateQuestions(songs, 1, options)[0] ?? null;
}

/** Number of distinct generated questions available (per difficulty, or in total). */
export function countGeneratedQuestions(
  songs: SongListItem[],
  difficulty?: QuizDifficulty,
): number {
  return candidatesFor(toQuizData(songs), difficulty).reduce((sum, group) => sum + group.length, 0);
}

/**
 * Looks a generated question up by its key and returns what's needed to check an
 * answer (#14), so the server decides `correct` instead of trusting the browser.
 * The correct answer only depends on the subject, not on the random wrong answers.
 * Null when the key doesn't exist (anymore) for these songs.
 */
export function findGeneratedAnswer(
  songs: SongListItem[],
  key: string,
): { difficulty: QuizDifficulty; correctAnswer: string } | null {
  const template = TEMPLATES.find(({ id }) => key.startsWith(`gen-${id}-`));
  if (!template) return null;
  const candidate = template.candidates(toQuizData(songs)).find((c) => c.key === key);
  if (!candidate) return null;
  return {
    difficulty: template.difficulty,
    correctAnswer: candidate.build(Math.random).correctAnswer,
  };
}
