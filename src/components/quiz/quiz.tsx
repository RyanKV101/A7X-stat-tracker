import { connection } from "next/server";

import { QuizIcon } from "@/components/icons";
import { EmptyState, Skeleton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getQuizBank } from "@/lib/quiz/bank";
import { getSongs } from "@/lib/songs";

import { QuizGame } from "./quiz-game";

/**
 * Loads the question bank, the songs (for generated questions) and the user,
 * then hands everything to the client-side game. Rendered at request time, so
 * builds don't need the database; bank and songs are cached on the server.
 */
export async function Quiz() {
  await connection();
  const [bank, songs, user] = await Promise.all([getQuizBank(), getSongs(), getCurrentUser()]);

  if (bank.length === 0 && songs.length === 0) {
    return (
      <EmptyState
        icon={<QuizIcon />}
        title="The questions are on their way"
        description="There are no questions yet. Check back soon."
      />
    );
  }

  return <QuizGame bank={bank} songs={songs} loggedIn={user !== null} />;
}

/** Same layout as the difficulty picker, shown while the quiz loads. */
export function QuizSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status">
      <span className="sr-only">Loading the quiz…</span>
      <Skeleton className="h-7 w-48" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="border-border bg-surface flex flex-col gap-3 rounded-sm border px-5 py-5 sm:flex-row sm:items-center sm:gap-8 sm:px-9 sm:py-8"
          >
            <Skeleton className="h-7 w-32 sm:w-44" />
            <Skeleton className="h-4 w-full max-w-xs" />
          </div>
        ))}
      </div>
    </div>
  );
}
