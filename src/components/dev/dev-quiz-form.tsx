"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { createQuizQuestion, updateQuizQuestion } from "@/app/dev/content-actions";
import { CheckIcon, TrashIcon } from "@/components/icons";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  ANSWER_MAX,
  EXPLANATION_MAX,
  firstErrorField,
  normalizeQuizDraft,
  QUESTION_MAX,
  QUIZ_CATEGORIES,
  QUIZ_CATEGORY_LABELS,
  QUIZ_DIFFICULTY_LABELS,
  QUIZ_DIFFICULTY_OPTIONS,
  quizDraftErrors,
  SOURCES_MAX,
  suggestQuizSlug,
  type QuizDraftField,
  type QuizQuestionDraft,
} from "@/lib/dev/quiz";
import { charCount } from "@/lib/profile/validation";
import type { QuizCategory, QuizDifficulty } from "@/lib/quiz/generated-questions";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

const LETTERS = ["A", "B", "C", "D"];

/**
 * Add or edit a bank question (#35, owner + devs): category, difficulty, the question, 4 answers
 * with the right one marked, an explanation and up to 5 sources. Same rules as the seed script,
 * checked here first and again on the server and in the database. A new question gets a slug
 * suggested from its text (editable until saved; fixed afterwards, the seed matches on it).
 * Submits via `onSubmit` (no form reset, see #32).
 */
export function DevQuizForm({
  questionId,
  initial,
  otherQuestions,
}: {
  /** Null for a new question. */
  questionId: number | null;
  initial: QuizQuestionDraft;
  /** Texts of the other questions, to catch duplicates before saving. */
  otherQuestions: string[];
}) {
  const id = useId();
  const router = useRouter();
  const isNew = questionId === null;
  const [draft, setDraft] = useState<QuizQuestionDraft>(initial);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Partial<Record<QuizDraftField, string>>>({});
  const { pending, result, setResult, run } = useDevAction();
  const fieldId = (field: QuizDraftField) => `${id}-${field}`;

  function update(next: Partial<QuizQuestionDraft>, cleared: QuizDraftField[]) {
    setDraft((current) => {
      const merged = { ...current, ...next };
      if (isNew && !slugTouched && (next.question !== undefined || next.category !== undefined)) {
        merged.slug = suggestQuizSlug(merged.category, merged.question);
      }
      return merged;
    });
    setErrors((current) => {
      const copy = { ...current };
      for (const field of cleared) delete copy[field];
      return copy;
    });
    if (result) setResult(null);
  }

  function setAnswer(index: number, value: string) {
    const answers = [...draft.answers] as QuizQuestionDraft["answers"];
    answers[index] = value;
    update({ answers }, [`answer-${index}`]);
  }

  function setSource(index: number, part: "title" | "url", value: string) {
    const sources = draft.sources.map((s, i) => (i === index ? { ...s, [part]: value } : s));
    update({ sources }, [`source-${part}-${index}`, "sources"]);
  }

  function focus(field: QuizDraftField) {
    const target =
      field === "correct"
        ? document.querySelector<HTMLInputElement>(`input[name="${id}-correct"]:checked`)
        : field === "sources"
          ? document.getElementById(fieldId("source-title-0"))
          : document.getElementById(fieldId(field));
    target?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const normalized = normalizeQuizDraft(draft);
    const found = quizDraftErrors(normalized, { isNew, otherQuestions });
    const first = firstErrorField(found);
    if (first) {
      setErrors(found);
      focus(first);
      return;
    }
    run(
      () => (isNew ? createQuizQuestion(normalized) : updateQuizQuestion(questionId, normalized)),
      (ok) => {
        if (isNew && ok.status === "ok" && ok.id) router.push(`/dev/quiz/${ok.id}`);
      },
    );
  }

  const serverField =
    result?.status === "error" && result.field ? (result.field as QuizDraftField) : null;
  const errorOf = (field: QuizDraftField) =>
    errors[field] ??
    (serverField === field && result?.status === "error" ? result.message : undefined);

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={isNew ? "New question" : "Edit question"}
      className="flex flex-col gap-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          id={fieldId("category")}
          label="Category"
          value={draft.category}
          onChange={(event) =>
            update({ category: event.target.value as QuizCategory }, ["category"])
          }
          options={QUIZ_CATEGORIES.map((c) => ({ value: c, label: QUIZ_CATEGORY_LABELS[c] }))}
          error={errorOf("category")}
        />
        <Select
          id={fieldId("difficulty")}
          label="Difficulty"
          value={draft.difficulty}
          onChange={(event) =>
            update({ difficulty: event.target.value as QuizDifficulty }, ["difficulty"])
          }
          options={QUIZ_DIFFICULTY_OPTIONS.map((d) => ({
            value: d,
            label: QUIZ_DIFFICULTY_LABELS[d],
          }))}
          error={errorOf("difficulty")}
        />
      </div>

      <Textarea
        id={fieldId("question")}
        label="Question"
        rows={2}
        value={draft.question}
        onChange={(event) => update({ question: event.target.value }, ["question", "slug"])}
        hint={`${charCount(draft.question.trim())} / ${QUESTION_MAX}`}
        error={errorOf("question")}
      />

      {isNew ? (
        <Input
          id={fieldId("slug")}
          label="Slug"
          value={draft.slug}
          onChange={(event) => {
            setSlugTouched(true);
            update({ slug: event.target.value }, ["slug"]);
          }}
          hint="Stable name of the question, suggested from its text. Can't be changed after saving."
          error={errorOf("slug")}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
        />
      ) : (
        <p className="text-subtle text-sm">
          Slug: <span className="text-muted font-mono break-all">{draft.slug}</span>
        </p>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="text-muted mb-1 text-sm font-medium">
          Answers <span className="text-subtle font-normal">(mark the right one)</span>
        </legend>
        {draft.answers.map((answer, index) => {
          const key = `answer-${index}` as const;
          const checked = draft.correct === index;
          return (
            <div key={key} className="flex items-start gap-3">
              <label
                className={cn(
                  "group relative mt-6 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-sm border text-sm font-semibold transition-colors",
                  "border-border-strong bg-ink-950 text-muted hover:border-bone-400",
                  "has-checked:border-emerald-700 has-checked:bg-emerald-900 has-checked:text-emerald-300",
                  "has-focus-visible:shadow-glow-gold",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-correct`}
                  value={index}
                  checked={checked}
                  onChange={() => update({ correct: index }, ["correct"])}
                  className="sr-only"
                  aria-label={`Answer ${LETTERS[index]} is right`}
                />
                <span aria-hidden="true" className="group-has-checked:hidden">
                  {LETTERS[index]}
                </span>
                <CheckIcon aria-hidden="true" className="hidden size-4 group-has-checked:block" />
              </label>
              <Input
                id={fieldId(key)}
                label={`Answer ${LETTERS[index]}${checked ? " (right)" : ""}`}
                value={answer}
                onChange={(event) => setAnswer(index, event.target.value)}
                error={errorOf(key)}
                maxLength={ANSWER_MAX * 2}
                autoComplete="off"
                className="flex-1"
              />
            </div>
          );
        })}
        {errorOf("correct") && <p className="text-danger text-xs">{errorOf("correct")}</p>}
      </fieldset>

      <Textarea
        id={fieldId("explanation")}
        label="Explanation"
        rows={3}
        value={draft.explanation}
        onChange={(event) => update({ explanation: event.target.value }, ["explanation"])}
        hint={`Shown after answering. ${charCount(draft.explanation.trim())} / ${EXPLANATION_MAX}`}
        error={errorOf("explanation")}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-muted mb-1 text-sm font-medium">
          Sources{" "}
          <span className="text-subtle font-normal">
            (where the fact can be checked; shown as links)
          </span>
        </legend>
        {draft.sources.map((source, index) => (
          <div
            key={index}
            role="group"
            aria-label={`Source ${index + 1}`}
            className="border-border flex flex-col gap-3 rounded-sm border p-3 sm:flex-row sm:items-start"
          >
            <Input
              id={fieldId(`source-title-${index}`)}
              label="Name"
              placeholder="Wikipedia: Nightmare"
              value={source.title}
              onChange={(event) => setSource(index, "title", event.target.value)}
              error={errorOf(`source-title-${index}`)}
              autoComplete="off"
              className="sm:w-2/5"
            />
            <Input
              id={fieldId(`source-url-${index}`)}
              label="Link"
              type="url"
              placeholder="https://"
              value={source.url}
              onChange={(event) => setSource(index, "url", event.target.value)}
              error={errorOf(`source-url-${index}`)}
              autoComplete="off"
              spellCheck={false}
              className="flex-1"
            />
            {draft.sources.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0 sm:mt-6"
                onClick={() =>
                  update({ sources: draft.sources.filter((_, i) => i !== index) }, ["sources"])
                }
              >
                <TrashIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only sm:not-sr-only">Remove</span>
                <span className="sr-only"> source {index + 1}</span>
              </Button>
            )}
          </div>
        ))}
        {errorOf("sources") && <p className="text-danger text-xs">{errorOf("sources")}</p>}
        {draft.sources.length < SOURCES_MAX && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => {
              update({ sources: [...draft.sources, { title: "", url: "" }] }, ["sources"]);
              const next = draft.sources.length;
              requestAnimationFrame(() =>
                document.getElementById(fieldId(`source-title-${next}`))?.focus(),
              );
            }}
          >
            Add a source
          </Button>
        )}
      </fieldset>

      {result && !(result.status === "error" && serverField) && <DevResult result={result} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" aria-disabled={pending} className={disabledLook}>
          {pending ? "Saving…" : isNew ? "Add question" : "Save question"}
        </Button>
      </div>
    </form>
  );
}
