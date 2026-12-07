import { unstable_rethrow } from "next/navigation";

import type { QuizDifficulty } from "@/lib/quiz/generated-questions";
import { createClient } from "@/lib/supabase/server";

export type DifficultyStats = { answered: number; correct: number };

export type QuizStats = {
  answered: number;
  correct: number;
  perDifficulty: Record<QuizDifficulty, DifficultyStats>;
  /** Longest run of correct answers ever. */
  bestStreak: number;
  /** Correct answers since the last wrong one. */
  currentStreak: number;
  lastAnsweredAt: string | null;
};

export const QUIZ_DIFFICULTIES: readonly QuizDifficulty[] = ["easy", "medium", "hard"];

/** Share of correct answers as a whole percentage, or null when nothing was answered. */
export function accuracy({ answered, correct }: DifficultyStats): number | null {
  return answered === 0 ? null : Math.round((correct / answered) * 100);
}

/**
 * All-time quiz stats for a user (#14), computed by the `quiz_stats` database
 * function. Anyone's, as long as `can_view_stats` allows it (the owner's privacy setting, #30/#32).
 * Null when they can't be loaded (the page shows a message instead of zeros).
 */
export async function getQuizStats(userId: string): Promise<QuizStats | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("quiz_stats", { p_user_id: userId }).single();
    if (error || !data) return null;

    return {
      answered: data.total_answered,
      correct: data.total_correct,
      perDifficulty: {
        easy: { answered: data.easy_answered, correct: data.easy_correct },
        medium: { answered: data.medium_answered, correct: data.medium_correct },
        hard: { answered: data.hard_answered, correct: data.hard_correct },
      },
      bestStreak: data.best_streak,
      currentStreak: data.current_streak,
      lastAnsweredAt: data.last_answered_at,
    };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
