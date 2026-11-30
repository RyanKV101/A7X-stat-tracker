import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { SongGrid, SongGridSkeleton } from "@/components/songs/song-grid";

export const metadata: Metadata = {
  title: "Songs",
  description: "Browse, search and filter every Avenged Sevenfold song, album by album.",
};

export default function SongsPage() {
  return (
    <Container className="flex flex-col gap-10 py-12">
      <PageHeader
        eyebrow="Discography"
        title="Songs"
        description="Every Avenged Sevenfold song, from Sounding the Seventh Trumpet to STATICA."
      />
      <Suspense fallback={<SongGridSkeleton />}>
        <SongGrid />
      </Suspense>
    </Container>
  );
}
