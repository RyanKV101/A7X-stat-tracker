import { cacheLife, cacheTag } from "next/cache";

import { createPublicClient } from "@/lib/supabase/public";

import type { QuizCategory, QuizDifficulty } from "./generated-questions";
import { parseSources, type QuizSource } from "./sources";

export { parseSources, type QuizSource };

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
