import type { Metadata } from "next";
import { Suspense } from "react";

import { DevQuizBank } from "@/components/dev/dev-quiz-pages";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Quiz · Dev panel" };

/** `/dev/quiz` (#35, owner + devs): the hand-checked question bank. */
export default function DevQuizPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DevQuizBank />
    </Suspense>
  );
}
