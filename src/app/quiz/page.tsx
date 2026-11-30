import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { Quiz, QuizSkeleton } from "@/components/quiz/quiz";

export const metadata: Metadata = {
  title: "Quiz",
  description: "Test how well you know Avenged Sevenfold with random questions, from easy to hard.",
};

export default function QuizPage() {
  return (
    <Container className="flex flex-col gap-10 py-12">
      <PageHeader
        eyebrow="Test yourself"
        title="Quiz"
        description="Random questions about the band, its songs and albums. Pick a difficulty and see how far you get."
      />
      <Suspense fallback={<QuizSkeleton />}>
        <Quiz />
      </Suspense>
    </Container>
  );
}
