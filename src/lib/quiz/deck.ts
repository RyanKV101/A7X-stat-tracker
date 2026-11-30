import type { SongListItem } from "@/lib/songs";

import type { BankQuestion, QuizSource } from "./bank";
import {
  countGeneratedQuestions,
  generateQuestion,
  type QuizCategory,
  type QuizDifficulty,
} from "./generated-questions";

/**
 * Picks the next quiz question (#13): a mix of hand-checked bank questions
 * and questions generated from the song data, skipping the ones already asked.
 *
 * Pure module (no server imports): runs in the browser. Only import types
 * from `./bank` here, it pulls in the server cache.
 */

/** `mixed` = every difficulty. */
export type QuizMode = QuizDifficulty | "mixed";

export const QUIZ_MODES: readonly QuizMode[] = ["easy", "medium", "hard", "mixed"];

export type QuizQuestion = {
  /** `bank-<slug>` or `gen-<template>-<subject>`: same key = same question. */
  key: string;
  /** `quiz_questions.id` for bank questions, null for generated ones. */
  questionId: number | null;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  question: string;
  /** 4 answers in random order. */
  answers: string[];
  correctAnswer: string;
  explanation: string | null;
  sources: QuizSource[];
};

type Random = () => number;

/**
 * Chance of a bank question while both pools still have questions left.
 * The generated pool is much bigger (1,519 vs 220), so an even split keeps
 * the hand-written questions from getting buried.
 */
export const BANK_SHARE = 0.5;

export function bankKey(question: Pick<BankQuestion, "slug">): string {
  return `bank-${question.slug}`;
}

function difficultyOf(mode: QuizMode): QuizDifficulty | undefined {
  return mode === "mixed" ? undefined : mode;
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function fromBank(question: BankQuestion, random: Random): QuizQuestion {
  return {
    key: bankKey(question),
    questionId: question.id,
    category: question.category,
    difficulty: question.difficulty,
    question: question.question,
    // Stored with the correct answer at a fixed spot per question: shuffle on display.
    answers: shuffle(question.answers, random),
    correctAnswer: question.correctAnswer,
    explanation: question.explanation,
    sources: question.sources,
  };
}

function bankPool(bank: readonly BankQuestion[], mode: QuizMode): BankQuestion[] {
  const difficulty = difficultyOf(mode);
  return bank.filter((question) => !difficulty || question.difficulty === difficulty);
}

export type NextQuestionOptions = {
  mode: QuizMode;
  /** Keys asked this session; never picked again. */
  exclude: ReadonlySet<string>;
  /** Defaults to `Math.random`. */
  random?: Random;
};

/** A random question that hasn't been asked yet, or null when every one has been. */
export function nextQuestion(
  bank: readonly BankQuestion[],
  songs: SongListItem[],
  { mode, exclude, random = Math.random }: NextQuestionOptions,
): QuizQuestion | null {
  const bankLeft = bankPool(bank, mode).filter((question) => !exclude.has(bankKey(question)));
  const tryBank = bankLeft.length > 0 && random() < BANK_SHARE;

  if (tryBank) {
    return fromBank(bankLeft[Math.floor(random() * bankLeft.length)], random);
  }

  const generated = generateQuestion(songs, { difficulty: difficultyOf(mode), exclude, random });
  if (generated) {
    return {
      key: generated.key,
      questionId: null,
      category: generated.category,
      difficulty: generated.difficulty,
      question: generated.question,
      answers: generated.answers,
      correctAnswer: generated.correctAnswer,
      explanation: generated.explanation,
      sources: [],
    };
  }

  // Generated pool used up: fall back to whatever is left in the bank.
  return bankLeft.length > 0
    ? fromBank(bankLeft[Math.floor(random() * bankLeft.length)], random)
    : null;
}

/** Total questions per mode (bank + generated), for the difficulty picker. */
export function countQuestions(
  bank: readonly BankQuestion[],
  songs: SongListItem[],
  mode: QuizMode,
): number {
  return bankPool(bank, mode).length + countGeneratedQuestions(songs, difficultyOf(mode));
}
