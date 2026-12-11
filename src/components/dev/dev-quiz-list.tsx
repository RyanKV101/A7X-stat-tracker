"use client";

import Link from "@/components/link";
import { useDeferredValue, useId, useMemo, useState } from "react";

import { Badge, Card, Input, Select } from "@/components/ui";
import {
  QUIZ_CATEGORIES,
  QUIZ_CATEGORY_LABELS,
  QUIZ_DIFFICULTY_LABELS,
  QUIZ_DIFFICULTY_OPTIONS,
  quizSearchText,
  type DevQuizQuestion,
} from "@/lib/dev/quiz";

type Status = "all" | "active" | "inactive" | "panel";

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: "all", label: "Every question" },
  { value: "active", label: "In the quiz" },
  { value: "inactive", label: "Taken out" },
  { value: "panel", label: "Changed in the panel" },
];

/** Shown before "Show more". */
const PAGE = 50;

/**
 * The question bank in the dev panel (#35): search (slug, question, answers) and filters, all in
 * the browser (a few hundred questions). Every row links to its edit page.
 */
export function DevQuizList({ questions }: { questions: DevQuizQuestion[] }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const searchable = useMemo(
    () => questions.map((q) => ({ question: q, text: quizSearchText(q) })),
    [questions],
  );
  const words = deferredQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = searchable
    .filter(
      ({ question: q, text }) =>
        (!category || q.category === category) &&
        (!difficulty || q.difficulty === difficulty) &&
        (status === "all" ||
          (status === "active" && q.isActive) ||
          (status === "inactive" && !q.isActive) ||
          (status === "panel" && q.panelEditedAt !== null)) &&
        words.every((w) => text.includes(w)),
    )
    .map(({ question }) => question);
  const shown = matches.slice(0, limit);

  function resetLimit() {
    setLimit(PAGE);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          id={`${id}-search`}
          label="Search"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            resetLimit();
          }}
          placeholder="Words in the question or answers"
          autoComplete="off"
          className="sm:col-span-2 lg:col-span-1"
        />
        <Select
          id={`${id}-category`}
          label="Category"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            resetLimit();
          }}
          options={[
            { value: "", label: "All categories" },
            ...QUIZ_CATEGORIES.map((c) => ({ value: c, label: QUIZ_CATEGORY_LABELS[c] })),
          ]}
        />
        <Select
          id={`${id}-difficulty`}
          label="Difficulty"
          value={difficulty}
          onChange={(event) => {
            setDifficulty(event.target.value);
            resetLimit();
          }}
          options={[
            { value: "", label: "All difficulties" },
            ...QUIZ_DIFFICULTY_OPTIONS.map((d) => ({ value: d, label: QUIZ_DIFFICULTY_LABELS[d] })),
          ]}
        />
        <Select
          id={`${id}-status`}
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as Status);
            resetLimit();
          }}
          options={STATUS_OPTIONS}
        />
      </div>

      <p role="status" className="text-muted text-sm">
        {matches.length === questions.length
          ? `${questions.length.toLocaleString("en-US")} questions, ${questions.filter((q) => q.isActive).length.toLocaleString("en-US")} in the quiz.`
          : `${matches.length.toLocaleString("en-US")} of ${questions.length.toLocaleString("en-US")} questions match.`}
      </p>

      {shown.length > 0 && (
        <Card>
          <ul aria-label="Questions" className="divide-border divide-y">
            {shown.map((q) => (
              <li key={q.id} className="flex flex-col gap-2 px-4 py-4 sm:px-6">
                <Link
                  href={`/dev/quiz/${q.id}`}
                  className="text-foreground hover:text-gold-300 font-medium transition-colors"
                >
                  {q.question}
                </Link>
                <p className="text-muted text-sm">
                  <span className="sr-only">Answer: </span>
                  {q.correctAnswer}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{QUIZ_CATEGORY_LABELS[q.category]}</Badge>
                  <Badge variant="outline">{QUIZ_DIFFICULTY_LABELS[q.difficulty]}</Badge>
                  {!q.isActive && <Badge variant="crimson">Taken out</Badge>}
                  {q.panelEditedAt && <Badge variant="gold">Panel</Badge>}
                  <span className="text-subtle font-mono text-xs break-all">{q.slug}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {matches.length > shown.length && (
        <button
          type="button"
          onClick={() => setLimit((current) => current + PAGE)}
          className="text-gold-300 hover:text-gold-200 self-start text-sm font-medium underline underline-offset-4"
        >
          Show {Math.min(PAGE, matches.length - shown.length)} more
        </button>
      )}
    </div>
  );
}
