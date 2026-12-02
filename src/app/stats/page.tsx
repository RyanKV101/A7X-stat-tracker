import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { StatsGate, StatsGateSkeleton } from "@/components/stats/stats-gate";

export const metadata: Metadata = {
  title: "Stats",
  description:
    "Unlock your Avenged Sevenfold listening stats with your Spotify streaming history or ListenBrainz.",
};

export default function StatsPage() {
  return (
    <Container className="py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <PageHeader
          eyebrow="Your listening"
          title="Stats"
          description="Minutes listened, top songs and fun facts, from your Spotify history or ListenBrainz."
        />
        <Suspense fallback={<StatsGateSkeleton />}>
          <StatsGate />
        </Suspense>
      </div>
    </Container>
  );
}
