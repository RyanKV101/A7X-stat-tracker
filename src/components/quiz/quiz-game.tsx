"use client";

import Link from "@/components/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { ArrowRightIcon, CheckIcon, CloseIcon, QuizIcon, ShuffleIcon } from "@/components/icons";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { saveQuizAnswer, type SaveQuizAnswerResult } from "@/app/quiz/actions";
import { requestAchievementCheck } from "@/lib/achievements/achievements";
import { cn } from "@/lib/cn";
import type { BankQuestion } from "@/lib/quiz/bank";
import {
  countQuestions,
  nextQuestion,
  QUIZ_MODES,
  type QuizMode,
  type QuizQuestion,
} from "@/lib/quiz/deck";
import type { QuizCategory } from "@/lib/quiz/generated-questions";
import type { SongListItem } from "@/lib/songs";

const MODE_INFO: Record<QuizMode, { label: string; description: string }> = {
  easy: { label: "Easy", description: "For anyone who's spun a record or two." },
  medium: { label: "Medium", description: "You know the deep cuts." },
  hard: { label: "Hard", description: "Track numbers, line-ups and trivia." },
  mixed: { label: "Mixed", description: "A bit of everything." },
};

/** How many of the three bars light up per difficulty; mixed gets a shuffle icon. */
const LEVELS: Record<Exclude<QuizMode, "mixed">, number> = { easy: 1, medium: 2, hard: 3 };
const BAR_HEIGHTS = ["h-2", "h-3.5", "h-5"];

/** Small level marker on a difficulty row (decorative: the label already says it). */
function LevelMark({ mode }: { mode: QuizMode }) {
  if (mode === "mixed") return <ShuffleIcon className="text-gold-400 size-5" />;
  return (
    <span aria-hidden="true" className="flex h-5 items-end gap-1">
      {BAR_HEIGHTS.map((height, i) => (
        <span
          key={height}
          className={cn("w-1.5", height, i < LEVELS[mode] ? "bg-gold-400" : "bg-ink-600")}
        />
      ))}
    </span>
  );
}

const CATEGORY_LABELS: Record<QuizCategory, string> = {
  songs: "Songs",
  albums: "Albums",
  members: "Members",
  history: "History",
  fun_facts: "Fun facts",
};

const LETTERS = ["A", "B", "C", "D"];

/** Keys asked this browser session, so a refresh doesn't bring them back. */
const ASKED_STORAGE_KEY = "a7x-quiz-asked";

function loadAsked(): Set<string> {
  try {
    const stored = JSON.parse(sessionStorage.getItem(ASKED_STORAGE_KEY) ?? "[]");
    return new Set(Array.isArray(stored) ? stored.filter((key) => typeof key === "string") : []);
  } catch {
    return new Set();
  }
}

function storeAsked(asked: Set<string>) {
  try {
    sessionStorage.setItem(ASKED_STORAGE_KEY, JSON.stringify([...asked]));
  } catch {
    // Storage blocked or full: no repeats still holds until the page is reloaded.
  }
}

type Score = { answered: number; correct: number; streak: number; bestStreak: number };

const EMPTY_SCORE: Score = { answered: 0, correct: 0, streak: 0, bestStreak: 0 };

type QuizGameProps = {
  bank: BankQuestion[];
  songs: SongListItem[];
  loggedIn: boolean;
};

/**
 * The quiz (#13): pick a difficulty, then answer random questions (bank +
 * generated) without repeats this session. Answers are saved for logged-in users.
 */
export function QuizGame({ bank, songs, loggedIn }: QuizGameProps) {
  const [mode, setMode] = useState<QuizMode | null>(null);
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [score, setScore] = useState<Score>(EMPTY_SCORE);
  const [saveStatus, setSaveStatus] = useState<SaveQuizAnswerResult["status"] | null>(null);

  const askedRef = useRef<Set<string> | null>(null);
  /** Key of the question on screen, so a slow save can't report on the next one. */
  const currentKeyRef = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<"question" | "next" | "picker" | null>(null);

  const counts = useMemo(
    () =>
      Object.fromEntries(QUIZ_MODES.map((m) => [m, countQuestions(bank, songs, m)])) as Record<
        QuizMode,
        number
      >,
    [bank, songs],
  );

  // Move focus after the screen changes, so keyboard and screen reader users follow along.
  useEffect(() => {
    const target = focusTarget.current;
    focusTarget.current = null;
    if (target === "question") headingRef.current?.focus();
    if (target === "next") nextRef.current?.focus();
    if (target === "picker") pickerRef.current?.focus();
  });

  function asked(): Set<string> {
    askedRef.current ??= loadAsked();
    return askedRef.current;
  }

  function showNext(nextMode: QuizMode) {
    const next = nextQuestion(bank, songs, { mode: nextMode, exclude: asked() });
    if (next) {
      asked().add(next.key);
      storeAsked(asked());
    }
    currentKeyRef.current = next?.key ?? null;
    setMode(nextMode);
    setQuestion(next);
    setChosen(null);
    setSaveStatus(null);
    focusTarget.current = "question";
  }

  function answer(option: string) {
    if (!question || chosen !== null) return;
    const correct = option === question.correctAnswer;
    setChosen(option);
    setScore((s) => {
      const streak = correct ? s.streak + 1 : 0;
      return {
        answered: s.answered + 1,
        correct: s.correct + (correct ? 1 : 0),
        streak,
        bestStreak: Math.max(s.bestStreak, streak),
      };
    });
    focusTarget.current = "next";

    if (loggedIn) {
      const current = question.key;
      saveQuizAnswer(
        question.questionId !== null
          ? { questionId: question.questionId, answer: option }
          : { questionId: null, key: question.key, answer: option },
      )
        .catch((): SaveQuizAnswerResult => ({ status: "error" }))
        .then(({ status }) => {
          // A saved right answer can complete a streak (#48); the database decides.
          if (status === "saved" && correct) requestAchievementCheck({ scope: "quiz" });
          // Ignore a slow save that lands after moving on to the next question.
          if (currentKeyRef.current === current) setSaveStatus(status);
        });
    }
  }

  function backToPicker() {
    currentKeyRef.current = null;
    setMode(null);
    setQuestion(null);
    setChosen(null);
    focusTarget.current = "picker";
  }

  function startOver() {
    if (!mode) return;
    askedRef.current = new Set();
    storeAsked(askedRef.current);
    setScore(EMPTY_SCORE);
    showNext(mode);
  }

  const guestNote = !loggedIn && (
    <p className="text-muted text-sm">
      Playing as a guest, so your score isn&apos;t saved.{" "}
      <Link
        href="/login?next=/quiz"
        className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
      >
        Log in
      </Link>{" "}
      or{" "}
      <Link
        href="/signup"
        className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
      >
        create an account
      </Link>{" "}
      to keep track of it.
    </p>
  );

  const statsNote = loggedIn && (
    <p className="text-muted text-sm">
      Your answers are saved. See your all-time accuracy and streaks on{" "}
      <Link
        href="/profile"
        className="text-gold-300 hover:text-gold-200 underline underline-offset-4"
      >
        your profile
      </Link>
      .
    </p>
  );

  if (mode === null) {
    return (
      <section aria-labelledby="quiz-picker-heading" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2
            id="quiz-picker-heading"
            ref={pickerRef}
            tabIndex={-1}
            className="text-h3 text-foreground outline-none"
          >
            Pick a difficulty
          </h2>
          {guestNote}
          {statsNote}
        </div>
        <ul className="flex flex-col gap-3">
          {QUIZ_MODES.map((m) => (
            <li key={m}>
              <button
                type="button"
                onClick={() => showNext(m)}
                disabled={counts[m] === 0}
                className={cn(
                  "group border-border bg-surface grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-sm border px-5 py-5 text-left",
                  "sm:grid-cols-[13.75rem_minmax(0,1fr)_auto_1.5rem] sm:gap-x-8 sm:px-9 sm:py-7.5",
                  "ease-out-soft transition-colors duration-200",
                  "hover:border-gold-700 hover:bg-surface-raised disabled:pointer-events-none disabled:opacity-50",
                )}
              >
                <span className="font-display text-gold-300 group-hover:text-gold-200 sm:text-h2 text-2xl font-semibold tracking-wider uppercase">
                  {MODE_INFO[m].label}
                </span>
                <span className="text-muted col-span-2 row-start-2 text-sm sm:col-span-1 sm:row-start-auto sm:text-base">
                  {MODE_INFO[m].description}
                </span>
                <span className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto">
                  <LevelMark mode={m} />
                </span>
                <ArrowRightIcon className="text-subtle group-hover:text-gold-400 ease-out-soft hidden size-6 transition-[color,transform] duration-200 group-hover:translate-x-1.5 sm:block" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const scoreBar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <Badge variant="gold">{MODE_INFO[mode].label}</Badge>
        <Button variant="ghost" size="sm" onClick={backToPicker}>
          Change difficulty
        </Button>
      </div>
      <dl className="text-muted flex gap-5 text-sm">
        <div className="flex gap-1.5">
          <dt>Score</dt>
          <dd className="text-foreground font-semibold tabular-nums">
            {score.correct}/{score.answered}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt>Streak</dt>
          <dd className="text-foreground font-semibold tabular-nums">{score.streak}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt>Best</dt>
          <dd className="text-foreground font-semibold tabular-nums">{score.bestStreak}</dd>
        </div>
      </dl>
    </div>
  );

  if (!question) {
    return (
      <div className="flex flex-col gap-6">
        {scoreBar}
        <EmptyState
          icon={<QuizIcon />}
          title={
            mode === "mixed"
              ? "You've answered every question"
              : `You've answered every ${MODE_INFO[mode].label.toLowerCase()} question`
          }
          description="Nothing left that you haven't seen this session. Try another difficulty or start over."
          action={
            <>
              <Button variant="outline" onClick={backToPicker}>
                Pick another difficulty
              </Button>
              <Button onClick={startOver}>Start over</Button>
            </>
          }
        />
      </div>
    );
  }

  const answered = chosen !== null;
  const correct = chosen === question.correctAnswer;

  return (
    <div className="flex flex-col gap-6">
      {scoreBar}
      <Card className="flex flex-col gap-6 p-5 sm:p-8">
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">{question.difficulty}</Badge>
          <Badge>{CATEGORY_LABELS[question.category]}</Badge>
        </div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          id="quiz-question"
          className="text-h3 text-foreground outline-none"
        >
          {question.question}
        </h2>

        <ul className="grid gap-3 sm:grid-cols-2" aria-labelledby="quiz-question">
          {question.answers.map((option, index) => {
            const isCorrect = answered && option === question.correctAnswer;
            const isWrongPick = answered && option === chosen && !correct;
            return (
              <li key={option}>
                <button
                  type="button"
                  onClick={() => answer(option)}
                  aria-disabled={answered}
                  className={cn(
                    "flex h-full w-full items-center gap-3 rounded-md border px-4 py-3 text-left",
                    "ease-out-soft transition-[background-color,border-color,color] duration-200",
                    !answered &&
                      "border-border-strong bg-surface-raised text-foreground hover:border-gold-600 hover:bg-gold-900 cursor-pointer",
                    answered && "cursor-default",
                    answered && !isCorrect && !isWrongPick && "border-border text-subtle",
                    isCorrect && "border-emerald-400 bg-emerald-900 text-emerald-400",
                    isWrongPick && "border-crimson-400 bg-crimson-900 text-crimson-300",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "font-display flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                      answered ? "border-current" : "border-gold-700 text-gold-300",
                    )}
                  >
                    {isCorrect ? (
                      <CheckIcon className="size-4" />
                    ) : isWrongPick ? (
                      <CloseIcon className="size-4" />
                    ) : (
                      LETTERS[index]
                    )}
                  </span>
                  <span>{option}</span>
                  {isCorrect && <span className="sr-only">(correct answer)</span>}
                  {isWrongPick && <span className="sr-only">(your answer)</span>}
                </button>
              </li>
            );
          })}
        </ul>

        <div aria-live="polite" className="flex flex-col gap-4 empty:hidden">
          {answered && (
            <div
              className={cn(
                "flex flex-col gap-3 rounded-md border p-4",
                correct
                  ? "border-emerald-900 bg-emerald-900/40"
                  : "border-crimson-800 bg-crimson-900/40",
              )}
            >
              <p
                className={cn(
                  "font-display text-lg font-semibold tracking-wider uppercase",
                  correct ? "text-success" : "text-danger",
                )}
              >
                {correct ? "Correct!" : "Not quite"}
              </p>
              {!correct && (
                <p className="text-foreground text-sm">
                  The answer is <strong>{question.correctAnswer}</strong>.
                </p>
              )}
              {question.explanation && <p className="text-muted text-sm">{question.explanation}</p>}
              {question.sources.length > 0 && (
                <p className="text-subtle text-xs">
                  Source:{" "}
                  {question.sources.map((source, i) => (
                    <span key={source.url}>
                      {i > 0 && ", "}
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-gold-300 underline underline-offset-4"
                      >
                        {source.title}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}
        </div>

        {answered && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-subtle text-xs" role="status">
              {saveStatus === "saved" && "Answer saved to your profile."}
              {saveStatus === "error" && "Couldn't save this answer."}
            </p>
            <Button ref={nextRef} onClick={() => showNext(mode)}>
              Next question
            </Button>
          </div>
        )}
      </Card>
      {guestNote}
    </div>
  );
}
