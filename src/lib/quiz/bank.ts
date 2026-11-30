import { cacheLife, cacheTag } from "next/cache";

import { createPublicClient } from "@/lib/supabase/public";

import type { QuizCategory, QuizDifficulty } from "./generated-questions";

export type QuizSource = { title: string; url: string };

/** An active question from the hand-checked bank (`quiz_questions`, #11). */
export type BankQuestion = {
  id: number;
  slug: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  question: string;
  /** In stored order; shuffle before showing them. */
  answers: string[];
  correctAnswer: string;
  explanation: string | null;
  sources: QuizSource[];
};

/**
 * Every active bank question. Cached on the server for an hour (the bank only
 * changes on a re-seed); `revalidateTag("quiz-questions")` clears it.
 */
export async function getQuizBank(): Promise<BankQuestion[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("quiz-questions");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("quiz_questions")
    .select(
      "id, slug, category, difficulty, question, answers, correct_answer, explanation, source",
    )
    .eq("is_active", true)
    .order("id");

  if (error) throw new Error(`Could not load quiz questions: ${error.message}`);

  return data.map((row) => ({
    id: row.id,
    slug: row.slug,
    category: row.category,
    difficulty: row.difficulty,
    question: row.question,
    answers: row.answers,
    correctAnswer: row.correct_answer,
    explanation: row.explanation,
    sources: parseSources(row.source),
  }));
}

/**
 * `"Title — https://… | Title — https://…"` -> `[{ title, url }]`.
 * Parts without an http(s) URL are skipped, so a typo never renders a broken link.
 */
export function parseSources(source: string | null): QuizSource[] {
  if (!source) return [];
  return source.split(" | ").flatMap((part) => {
    const match = /^(.*?)\s+—\s+(https?:\/\/\S+)$/.exec(part.trim());
    return match ? [{ title: match[1], url: match[2] }] : [];
  });
}
