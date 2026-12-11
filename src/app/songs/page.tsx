import type { Metadata } from "next";
import Link from "@/components/link";
import { Suspense } from "react";

import { DatesThatMatter } from "@/components/dates/dates-that-matter";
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
      <PageHeader eyebrow="Discography" title="Songs" />
      <Suspense fallback={null}>
        <DatesThatMatter page="songs" className="-mt-4" />
      </Suspense>
      <Suspense fallback={<SongGridSkeleton />}>
        <SongGrid />
      </Suspense>
      <p className="text-subtle text-xs">
        Song titles, durations and cover art come from Spotify; each card links to the song on
        Spotify. More in our{" "}
        <Link
          href="/privacy#credits"
          className="text-muted hover:text-gold-300 underline underline-offset-4"
        >
          credits
        </Link>
        .
      </p>
    </Container>
  );
}
