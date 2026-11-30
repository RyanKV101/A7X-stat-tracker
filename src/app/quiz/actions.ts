"use server";

import { findGeneratedAnswer, type QuizDifficulty } from "@/lib/quiz/generated-questions";
import { getSongs } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

export type SaveQuizAnswerInput =
  /** Bank question: checked against its `quiz_questions` row. */
  | { questionId: number; answer: string }
  /** Generated question (no DB row): rebuilt from its key and checked against the song data (#14). */
  | { questionId: null; key: string; answer: string };

export type SaveQuizAnswerResult = { status: "saved" | "skipped" | "error" };

/**
 * Saves one answer as a `quiz_attempts` row for the logged-in user (#13).
 * The server decides `correct` and `difficulty` itself for every question, so
 * the browser can't inflate a score. Logged out = nothing is saved ("skipped").
 * Never throws: the quiz keeps going when saving fails.
 */
export async function saveQuizAnswer(input: SaveQuizAnswerInput): Promise<SaveQuizAnswerResult> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return { status: "skipped" };

    if (typeof input.answer !== "string") return { status: "error" };
    let attempt: { question_id: number | null; difficulty: QuizDifficulty; correct: boolean };

    if (input.questionId !== null) {
      if (!Number.isSafeInteger(input.questionId)) return { status: "error" };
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
      if (typeof input.key !== "string") return { status: "error" };
      // Generated question: rebuild it from its key with the same (cached) song data.
      const generated = findGeneratedAnswer(await getSongs(), input.key);
      if (!generated) return { status: "error" };
      attempt = {
        question_id: null,
        difficulty: generated.difficulty,
        correct: generated.correctAnswer === input.answer,
      };
    }

    const { error } = await supabase.from("quiz_attempts").insert({ ...attempt, user_id: userId });
    return { status: error ? "error" : "saved" };
  } catch {
    return { status: "error" };
  }
}
