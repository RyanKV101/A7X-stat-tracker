import Link from "next/link";

import { StatsIcon } from "@/components/icons";
import { buttonClasses, Card, CardContent, CardHeader, EmptyState } from "@/components/ui";

/**
 * Listening stats on the profile (#17). There's no listening data yet (#19-#24 add the upload,
 * ListenBrainz and the numbers), so this points to the stats page; replace it with the real summary
 * (minutes, plays, top song for the selected range) once #24 exists.
 */
export function ListeningStatsPreview() {
  return (
    <section aria-labelledby="listening-stats-heading">
      <Card>
        <CardHeader>
          <h2 id="listening-stats-heading" className="text-h3 text-foreground">
            Listening stats
          </h2>
        </CardHeader>
        <CardContent>
          <EmptyState
            as="h3"
            icon={<StatsIcon />}
            title="No listening data yet"
            description="Upload your Spotify streaming history or connect ListenBrainz to see your minutes, top songs and your listener title here."
            action={
              <Link href="/stats" className={buttonClasses({ variant: "outline" })}>
                Unlock your stats
              </Link>
            }
          />
        </CardContent>
      </Card>
    </section>
  );
}
