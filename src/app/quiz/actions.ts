"use server";

import { createClient } from "@/lib/supabase/server";
import type { QuizDifficulty } from "@/lib/quiz/generated-questions";

const DIFFICULTIES: readonly QuizDifficulty[] = ["easy", "medium", "hard"];

export type SaveQuizAnswerInput =
  /** Bank question: the server checks the answer itself. */
  | { questionId: number; answer: string }
  /** Generated question (no DB row): the browser checked it. */
  | { questionId: null; difficulty: QuizDifficulty; correct: boolean };

export type SaveQuizAnswerResult = { status: "saved" | "skipped" | "error" };

/**
 * Saves one answer as a `quiz_attempts` row for the logged-in user (#13).
 * Logged out = nothing is saved ("skipped"). Never throws: the quiz keeps going
 * when saving fails.
 */
export async function saveQuizAnswer(input: SaveQuizAnswerInput): Promise<SaveQuizAnswerResult> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return { status: "skipped" };

    let attempt: { question_id: number | null; difficulty: QuizDifficulty; correct: boolean };

    if (input.questionId !== null) {
      if (!Number.isSafeInteger(input.questionId) || typeof input.answer !== "string") {
        return { status: "error" };
      }
      // Bank question: correctness and difficulty come from the database, not the browser.
      const { data: question } = await supabase
        .from("quiz_questions")
        .select("id, difficulty, correct_answer")
        .eq("id", input.questionId)
        .eq("is_active", true)
        .maybeSingle();
      if (!question) return { status: "error" };
      attempt = {
        question_id: question.id,
        difficulty: question.difficulty,
        correct: question.correct_answer === input.answer,
      };
    } else {
      if (!DIFFICULTIES.includes(input.difficulty) || typeof input.correct !== "boolean") {
        return { status: "error" };
      }
      attempt = { question_id: null, difficulty: input.difficulty, correct: input.correct };
    }

    const { error } = await supabase.from("quiz_attempts").insert({ ...attempt, user_id: userId });
    return { status: error ? "error" : "saved" };
  } catch {
    return { status: "error" };
  }
}
