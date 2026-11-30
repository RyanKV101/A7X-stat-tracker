import { Container } from "@/components/layout/container";
import { SongGridSkeleton } from "@/components/songs/song-grid";
import { Skeleton } from "@/components/ui";

/** Songs page skeleton: same layout as the page that loads in. */
export default function SongsLoading() {
  return (
    <Container className="flex flex-col gap-10 py-12">
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <SongGridSkeleton />
    </Container>
  );
}
