import Link from "@/components/link";
import { notFound } from "next/navigation";

import { setQuizQuestionActive } from "@/app/dev/content-actions";
import { AlertIcon, ArrowLeftIcon, QuizIcon } from "@/components/icons";
import { Badge, buttonClasses, Card, EmptyState } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import { listDevQuizQuestions } from "@/lib/dev/content";
import { formatDevDate } from "@/lib/dev/format";
import { emptyQuizDraft, toQuizDraft } from "@/lib/dev/quiz";
import { parseSources } from "@/lib/quiz/sources";

import { DevActionButton } from "./dev-action";
import { DevQuizForm } from "./dev-quiz-form";
import { DevQuizList } from "./dev-quiz-list";

/*
 * Quiz pages of the dev panel (#35, owner + devs; mods get a 404): the bank at `/dev/quiz`, a new
 * question at `/dev/quiz/new` and one question at `/dev/quiz/<id>`. Render inside the panel gate.
 */

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-h3 text-foreground flex items-center gap-2">
        <QuizIcon className="text-gold-400 size-5" />
        {title}
      </h2>
      <p className="text-muted max-w-2xl text-sm">{description}</p>
    </div>
  );
}

function LoadError() {
  return (
    <EmptyState
      icon={<AlertIcon />}
      title="Couldn't load the questions"
      description="Something went wrong, or your role was changed. Try again in a moment."
    />
  );
}

function BackToBank() {
  return (
    <Link
      href="/dev/quiz"
      className={buttonClasses({ variant: "ghost", size: "sm", className: "self-start" })}
    >
      <ArrowLeftIcon className="size-4 shrink-0" aria-hidden="true" />
      All questions
    </Link>
  );
}

export async function DevQuizBank() {
  await requireDev();
  const questions = await listDevQuizQuestions();

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <Heading
          title="Quiz questions"
          description="The hand-checked question bank. Changes show in the quiz right away. Questions generated from the discography aren't listed: they follow the songs."
        />
        <Link href="/dev/quiz/new" className={buttonClasses({ className: "shrink-0" })}>
          Add a question
        </Link>
      </div>
      {questions ? <DevQuizList questions={questions} /> : <LoadError />}
    </section>
  );
}

export async function DevNewQuizQuestion() {
  await requireDev();
  const questions = await listDevQuizQuestions();

  return (
    <section className="flex flex-col gap-6">
      <BackToBank />
      <Heading
        title="New question"
        description="Hand-check the fact first and add where it can be checked. The question goes into the quiz as soon as it's added."
      />
      {questions ? (
        <Card className="p-6">
          <DevQuizForm
            questionId={null}
            initial={emptyQuizDraft()}
            otherQuestions={questions.map((q) => q.question)}
          />
        </Card>
      ) : (
        <LoadError />
      )}
    </section>
  );
}

export async function DevEditQuizQuestion({ questionId }: { questionId: number }) {
  await requireDev();
  const questions = await listDevQuizQuestions();
  if (!questions) {
    return (
      <section className="flex flex-col gap-6">
        <BackToBank />
        <LoadError />
      </section>
    );
  }
  const question = questions.find((q) => q.id === questionId);
  if (!question) notFound();

  return (
    <section className="flex flex-col gap-6">
      <BackToBank />
      <div className="flex flex-col gap-3">
        <Heading
          title="Edit question"
          description="Changes show in the quiz right away. Answers people already gave keep counting."
        />
        <div className="flex flex-wrap items-center gap-2">
          {question.isActive ? (
            <Badge variant="success">In the quiz</Badge>
          ) : (
            <Badge variant="crimson">Taken out of the quiz</Badge>
          )}
          {question.panelEditedAt ? (
            <Badge variant="gold">
              Changed in the panel {formatDevDate(question.panelEditedAt)}
            </Badge>
          ) : (
            <Badge variant="outline">From the seed file</Badge>
          )}
        </div>
      </div>

      <Card className="p-6">
        <DevQuizForm
          key={`${question.id}-${question.panelEditedAt ?? ""}`}
          questionId={question.id}
          initial={toQuizDraft(question, parseSources(question.source))}
          otherQuestions={questions.filter((q) => q.id !== question.id).map((q) => q.question)}
        />
      </Card>

      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-1">
          <h3 className="text-h3 text-foreground">
            {question.isActive ? "Take out of the quiz" : "Put back in the quiz"}
          </h3>
          <p className="text-muted max-w-2xl text-sm">
            {question.isActive
              ? "Nobody gets this question anymore. It isn't deleted: answers already given keep counting in quiz stats, and you can put it back."
              : "Players can get this question again."}
          </p>
        </div>
        <DevActionButton
          action={setQuizQuestionActive.bind(null, question.id, !question.isActive)}
          variant={question.isActive ? "danger" : "outline"}
          confirm={
            question.isActive
              ? {
                  title: "Take this question out of the quiz?",
                  description: question.question,
                  confirmLabel: "Take out",
                  danger: true,
                }
              : undefined
          }
        >
          {question.isActive ? "Take out of the quiz" : "Put back in the quiz"}
        </DevActionButton>
      </Card>
    </section>
  );
}
