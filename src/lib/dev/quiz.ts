import type { QuizCategory, QuizDifficulty } from "@/lib/quiz/generated-questions";
import { formatSources, type QuizSource } from "@/lib/quiz/sources";

/**
 * Rules for quiz questions edited in the dev panel (#35). The same checks as the seed script
 * (`scripts/quiz/seed.mts`) and the database (`quiz_question_values` in
 * `20261208180000_dev_content.sql`), which checks them again. Pure, so the form can use them.
 */

export const QUIZ_CATEGORIES = [
  "songs",
  "albums",
  "members",
  "history",
  "fun_facts",
] as const satisfies QuizCategory[];

export const QUIZ_CATEGORY_LABELS: Record<QuizCategory, string> = {
  songs: "Songs",
  albums: "Albums",
  members: "Members",
  history: "History",
  fun_facts: "Fun facts",
};

export const QUIZ_DIFFICULTY_OPTIONS = [
  "easy",
  "medium",
  "hard",
] as const satisfies QuizDifficulty[];

export const QUIZ_DIFFICULTY_LABELS: Record<QuizDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export const QUESTION_MAX = 300;
export const ANSWER_MAX = 120;
export const EXPLANATION_MAX = 1000;
export const SOURCE_TITLE_MAX = 120;
export const SOURCES_MAX = 5;
export const SLUG_MAX = 80;

/** What the form edits. `correct` is the index (0-3) of the right answer. */
export type QuizQuestionDraft = {
  slug: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  question: string;
  answers: [string, string, string, string];
  correct: number;
  explanation: string;
  sources: QuizSource[];
};

/** A question as the panel lists it (inactive ones too). */
export type DevQuizQuestion = {
  id: number;
  slug: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  question: string;
  answers: string[];
  correctAnswer: string;
  explanation: string | null;
  source: string | null;
  isActive: boolean;
  /** Set once the panel changed it; quiz:seed leaves it alone from then on. */
  panelEditedAt: string | null;
};

export type QuizDraftField =
  | "slug"
  | "category"
  | "difficulty"
  | "question"
  | `answer-${number}`
  | "correct"
  | "explanation"
  | `source-title-${number}`
  | `source-url-${number}`
  | "sources";

/** Trims and collapses whitespace (newlines included), like `normalize_content_text`. */
export function normalizeContentText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Characters as Postgres counts them (code points). */
function length(text: string): number {
  return [...text].length;
}

function hasControl(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || (code >= 127 && code < 160)) return true;
  }
  return false;
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Lowercase kebab-case: "Who wrote 'Bat Country'?" -> "who-wrote-bat-country". */
export function slugify(text: string, max = SLUG_MAX): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, max).replace(/-+$/, "");
}

/** `<category>-<first words of the question>`, like the seeded slugs (`fun-facts-...`). */
export function suggestQuizSlug(category: QuizCategory, question: string): string {
  const prefix = category.replace("_", "-");
  const words = slugify(question)
    .split("-")
    .filter((w) => !["the", "a", "an", "of", "which", "what", "who", "is", "was", "in"].includes(w))
    .slice(0, 5)
    .join("-");
  return slugify(words ? `${prefix}-${words}` : prefix);
}

export function isHttpUrl(text: string): boolean {
  if (!/^https?:\/\/\S+$/.test(text)) return false;
  try {
    new URL(text);
    return true;
  } catch {
    return false;
  }
}

/** The draft as it will be saved. */
export function normalizeQuizDraft(draft: QuizQuestionDraft): QuizQuestionDraft {
  return {
    ...draft,
    slug: draft.slug.trim().toLowerCase(),
    question: normalizeContentText(draft.question),
    answers: draft.answers.map(normalizeContentText) as QuizQuestionDraft["answers"],
    explanation: normalizeContentText(draft.explanation),
    sources: draft.sources
      .map((s) => ({ title: normalizeContentText(s.title), url: s.url.trim() }))
      .filter((s) => s.title || s.url),
  };
}

/** Problems per field (empty when the draft can be saved). Expects a normalized draft. */
export function quizDraftErrors(
  draft: QuizQuestionDraft,
  { isNew, otherQuestions = [] }: { isNew: boolean; otherQuestions?: readonly string[] },
): Partial<Record<QuizDraftField, string>> {
  const errors: Partial<Record<QuizDraftField, string>> = {};

  if (isNew) {
    if (!draft.slug) errors.slug = "Give the question a slug.";
    else if (!SLUG_PATTERN.test(draft.slug)) {
      errors.slug =
        "Use lowercase letters, numbers and single hyphens, like songs-bat-country-book.";
    } else if (length(draft.slug) > SLUG_MAX) errors.slug = `Keep it under ${SLUG_MAX} characters.`;
  }
  if (!QUIZ_CATEGORIES.includes(draft.category)) errors.category = "Pick a category.";
  if (!QUIZ_DIFFICULTY_OPTIONS.includes(draft.difficulty)) errors.difficulty = "Pick a difficulty.";

  if (!draft.question) errors.question = "Write the question.";
  else if (length(draft.question) > QUESTION_MAX) {
    errors.question = `Keep it under ${QUESTION_MAX} characters.`;
  } else if (hasControl(draft.question)) errors.question = "Remove the special characters.";
  else if (
    otherQuestions.some(
      (q) => normalizeContentText(q).toLowerCase() === draft.question.toLowerCase(),
    )
  ) {
    errors.question = "There's already a question with this text.";
  }

  const seen = new Map<string, number>();
  draft.answers.forEach((answer, i) => {
    const key = `answer-${i}` as const;
    if (!answer) errors[key] = "Fill in this answer.";
    else if (length(answer) > ANSWER_MAX) errors[key] = `Keep it under ${ANSWER_MAX} characters.`;
    else if (hasControl(answer)) errors[key] = "Remove the special characters.";
    else if (seen.has(answer.toLowerCase())) {
      errors[key] =
        `Same as answer ${String.fromCharCode(65 + (seen.get(answer.toLowerCase()) ?? 0))}.`;
    } else seen.set(answer.toLowerCase(), i);
  });
  if (!Number.isInteger(draft.correct) || draft.correct < 0 || draft.correct > 3) {
    errors.correct = "Mark which answer is right.";
  }

  if (!draft.explanation) {
    errors.explanation = "Explain the answer in a sentence or two (shown after answering).";
  } else if (length(draft.explanation) > EXPLANATION_MAX) {
    errors.explanation = `Keep it under ${EXPLANATION_MAX} characters.`;
  } else if (hasControl(draft.explanation)) errors.explanation = "Remove the special characters.";

  if (draft.sources.length === 0) errors.sources = "Add at least one source with a link.";
  else if (draft.sources.length > SOURCES_MAX)
    errors.sources = `Use at most ${SOURCES_MAX} sources.`;
  draft.sources.forEach((source, i) => {
    if (!source.title)
      errors[`source-title-${i}`] = "Name the source, like “Wikipedia: Nightmare”.";
    else if (length(source.title) > SOURCE_TITLE_MAX) {
      errors[`source-title-${i}`] = `Keep it under ${SOURCE_TITLE_MAX} characters.`;
    } else if (source.title.includes("|") || source.title.includes(" — ")) {
      errors[`source-title-${i}`] = "Leave out “|” and “ — ”: they separate sources.";
    } else if (hasControl(source.title))
      errors[`source-title-${i}`] = "Remove the special characters.";
    if (!isHttpUrl(source.url))
      errors[`source-url-${i}`] = "Paste a full link starting with https://.";
  });
  if (length(formatSources(draft.sources)) > 2000)
    errors.sources = "The sources are too long together.";

  return errors;
}

/** First field with a problem, in form order (for focus). */
export function firstErrorField(
  errors: Partial<Record<QuizDraftField, string>>,
): QuizDraftField | null {
  const order: QuizDraftField[] = [
    "category",
    "difficulty",
    "question",
    "slug",
    "answer-0",
    "answer-1",
    "answer-2",
    "answer-3",
    "correct",
    "explanation",
    "sources",
    ...Array.from(
      { length: SOURCES_MAX },
      (_, i) => [`source-title-${i}`, `source-url-${i}`] as const,
    ).flat(),
  ];
  return order.find((field) => errors[field]) ?? null;
}

/** A stored question -> the form's draft. */
export function toQuizDraft(question: DevQuizQuestion, sources: QuizSource[]): QuizQuestionDraft {
  const answers = [0, 1, 2, 3].map(
    (i) => question.answers[i] ?? "",
  ) as QuizQuestionDraft["answers"];
  return {
    slug: question.slug,
    category: question.category,
    difficulty: question.difficulty,
    question: question.question,
    answers,
    correct: Math.max(0, answers.indexOf(question.correctAnswer)),
    explanation: question.explanation ?? "",
    sources: sources.length ? sources : [{ title: "", url: "" }],
  };
}

export function emptyQuizDraft(): QuizQuestionDraft {
  return {
    slug: "",
    category: "songs",
    difficulty: "medium",
    question: "",
    answers: ["", "", "", ""],
    correct: 0,
    explanation: "",
    sources: [{ title: "", url: "" }],
  };
}

/** Lowercase search text of a question for the panel's filter. */
export function quizSearchText(question: DevQuizQuestion): string {
  return [question.slug, question.question, ...question.answers].join(" ").toLowerCase();
}
