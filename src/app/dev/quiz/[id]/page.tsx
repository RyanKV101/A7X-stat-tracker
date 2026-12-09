import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DevEditQuizQuestion } from "@/components/dev/dev-quiz-pages";
import { Skeleton } from "@/components/ui";
import { toContentId } from "@/lib/dev/content-ids";

export const metadata: Metadata = { title: "Question · Dev panel" };

/** `/dev/quiz/<id>` (#35, owner + devs): edit one bank question, take it out or put it back. */
export default async function DevQuizQuestionPage({ params }: PageProps<"/dev/quiz/[id]">) {
  const id = toContentId((await params).id);
  if (id === null) notFound();
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevEditQuizQuestion questionId={id} />
    </Suspense>
  );
}
