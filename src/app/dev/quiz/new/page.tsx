import type { Metadata } from "next";
import { Suspense } from "react";

import { DevNewQuizQuestion } from "@/components/dev/dev-quiz-pages";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "New question · Dev panel" };

/** `/dev/quiz/new` (#35, owner + devs). */
export default function DevNewQuizQuestionPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevNewQuizQuestion />
    </Suspense>
  );
}
