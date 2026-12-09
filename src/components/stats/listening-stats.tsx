"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import { StatsIcon } from "@/components/icons";
import { AlbumCover } from "@/components/songs/album-cover";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { formatStatsDate } from "@/lib/stats/export-request";
import type { FunFacts } from "@/lib/stats/fun-facts";
import type { Precision } from "@/lib/stats/listening";
import { listenerTitle, type ListenerTierConfig } from "@/lib/stats/listener-title";
import {
  formatCount,
  formatMinutes,
  hoursHint,
  LISTENING_RANGE_LABELS,
  LISTENING_RANGES,
  listeningRangeSearch,
  parseListeningRange,
  PRECISION_LABELS,
  type AlbumStat,
  type ListeningRange,
  type RangeStats,
  type SongStat,
} from "@/lib/stats/listening-stats";

import { ListenerTitleCard } from "./listener-title";
import { ListeningFunFacts } from "./listening-fun-facts";

/** Tab labels below `sm`, so all four fit without scrolling (the full label stays for screen readers). */
const SHORT_RANGE_LABELS: Record<ListeningRange, string> = {
  month: "1 mo",
  "half-year": "6 mo",
  year: "1 yr",
  lifetime: "All",
};

/** Songs shown before "Show all". */
const TOP_SONGS_LIMIT = 10;

const PRECISION_NOTES: Record<Precision, string> = {
  exact: "Exact: these minutes come straight from your Spotify file.",
  estimate:
    "Estimate: ListenBrainz doesn't record how long you listened, so minutes are plays × song length.",
  mixed:
    "Partly estimated: minutes from your Spotify file are exact, ListenBrainz minutes are plays × song length (marked ≈).",
};

/** The same notes about someone else's stats (#30). */
const OTHER_PRECISION_NOTES: Record<Precision, string> = {
  exact: "Exact: these minutes come straight from their Spotify file.",
  estimate:
    "Estimate: ListenBrainz doesn't record how long someone listened, so minutes are plays × song length.",
  mixed:
    "Partly estimated: minutes from their Spotify file are exact, ListenBrainz minutes are plays × song length (marked ≈).",
};

const PRECISION_BADGES: Record<Precision, "success" | "gold" | "outline"> = {
  exact: "success",
  estimate: "outline",
  mixed: "gold",
};

/**
 * The unlocked stats (#24): a range filter (last month / 6 months / last year / lifetime) with
 * listener title (#26), minutes, plays, top songs, top albums and fun facts (#25) for each. All four ranges arrive from the server at
 * once, so switching is instant. The range lives in the URL (`?range=`, default lifetime left
 * out), written with `replaceState` like the song filters (#10). `dataUpTo` = how far the
 * Spotify file reaches when ListenBrainz isn't connected (used in the empty-range message).
 * With `ownerName` (#30, someone else's profile) the copy talks about them instead of "you".
 * `tiers` = the listener titles from the database (#35, `loadListenerTiers`).
 */
export function ListeningStats({
  stats,
  funFacts,
  dataUpTo,
  ownerName,
  tiers,
}: {
  tiers: readonly ListenerTierConfig[];
  stats: Record<ListeningRange, RangeStats>;
  /** Null when only the fun facts failed to load (#25). */
  funFacts: Record<ListeningRange, FunFacts> | null;
  dataUpTo: string | null;
  ownerName?: string;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const range = parseListeningRange(searchParams.get("range"));

  function selectRange(value: string) {
    const next = parseListeningRange(value);
    // Keep other params, like the profile preview's `?as=` (#37).
    const params = new URLSearchParams(window.location.search);
    params.delete("range");
    new URLSearchParams(listeningRangeSearch(next)).forEach((v, key) => params.set(key, v));
    const query = params.toString();
    const search = query ? `?${query}` : "";
    window.history.replaceState(null, "", `${pathname}${search}${window.location.hash}`);
  }

  return (
    <section aria-labelledby="listening-heading" className="flex flex-col gap-5">
      <h2 id="listening-heading" className="text-h3 text-foreground">
        {ownerName ? "Listening stats" : "Your listening"}
      </h2>
      <Card className="p-5 sm:p-8">
        <Tabs defaultValue={range} value={range} onValueChange={selectRange}>
          <TabsList label="Time range">
            {LISTENING_RANGES.map((key) => (
              <TabsTrigger key={key} value={key} className="flex-1 sm:flex-none">
                <span aria-hidden="true" className="sm:hidden">
                  {SHORT_RANGE_LABELS[key]}
                </span>
                <span className="sr-only sm:not-sr-only">{LISTENING_RANGE_LABELS[key]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {LISTENING_RANGES.map((key) => (
            <TabsContent key={key} value={key}>
              <RangePanel
                stats={stats[key]}
                funFacts={funFacts ? funFacts[key] : null}
                dataUpTo={dataUpTo}
                ownerName={ownerName}
                tiers={tiers}
              />
            </TabsContent>
          ))}
        </Tabs>
      </Card>
    </section>
  );
}

function RangePanel({
  stats,
  funFacts,
  dataUpTo,
  ownerName,
  tiers,
}: {
  tiers: readonly ListenerTierConfig[];
  stats: RangeStats;
  funFacts: FunFacts | null;
  dataUpTo: string | null;
  ownerName?: string;
}) {
  const since = stats.since ? formatStatsDate(new Date(stats.since)) : null;
  const period = since ? `Since ${since}` : ownerName ? "All plays" : "All your plays";
  const notes = ownerName ? OTHER_PRECISION_NOTES : PRECISION_NOTES;

  if (stats.plays === 0) {
    const fileEnds = dataUpTo && stats.since && dataUpTo < stats.since;
    return (
      <div className="flex flex-col gap-4">
        <p className="text-muted text-sm">{period}</p>
        <EmptyState
          as="h3"
          icon={<StatsIcon />}
          title="No plays in this range"
          description={
            fileEnds
              ? `Your Spotify data runs up to ${formatStatsDate(new Date(dataUpTo))}, before this range starts. Upload a newer export or connect ListenBrainz to fill it in.`
              : "Nothing from Avenged Sevenfold here yet. Try a longer range."
          }
        />
      </div>
    );
  }

  const topSong = stats.songs[0];
  const topAlbum = stats.albums[0];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted text-sm">{period}</p>
        {stats.precision && (
          <Badge variant={PRECISION_BADGES[stats.precision]}>
            {PRECISION_LABELS[stats.precision]}
          </Badge>
        )}
      </div>

      <ListenerTitleCard title={listenerTitle(stats.range, stats.msPlayed, tiers)} />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Minutes"
          value={formatMinutes(stats)}
          hint={hoursHint(stats.msPlayed) ?? undefined}
        />
        <StatTile
          label="Plays"
          value={formatCount(stats.plays)}
          hint={`${formatCount(stats.songsPlayed)} different ${stats.songsPlayed === 1 ? "song" : "songs"}`}
        />
        {topSong && (
          <StatTile
            label="Top song"
            value={topSong.title}
            hint={`${formatCount(topSong.plays)} ${plural(topSong.plays, "play")}`}
            text
          />
        )}
        {topAlbum && (
          <StatTile
            label="Top album"
            value={topAlbum.title}
            hint={`${formatCount(topAlbum.plays)} ${plural(topAlbum.plays, "play")}`}
            text
          />
        )}
      </dl>

      <TopSongs songs={stats.songs} />
      <TopAlbums albums={stats.albums} />
      <ListeningFunFacts facts={funFacts} range={stats.range} ownerName={ownerName} />

      <div className="border-border text-subtle flex flex-col gap-1 border-t pt-4 text-xs">
        {stats.precision && <p>{notes[stats.precision]}</p>}
        <p>A play counts from 30 seconds, like on Spotify. Shorter plays still add minutes.</p>
        <p>Fun facts use Amsterdam time; skips include short plays.</p>
      </div>
    </div>
  );
}

function plural(count: number, word: string): string {
  return count === 1 ? word : `${word}s`;
}

function StatTile({
  label,
  value,
  hint,
  text = false,
}: {
  label: string;
  value: string;
  hint?: string;
  /** A name instead of a number: smaller, wraps. */
  text?: boolean;
}) {
  return (
    <div className="border-border bg-surface-raised flex min-w-0 flex-col gap-1 rounded-md border p-4">
      <dt className="text-eyebrow text-subtle font-semibold uppercase">{label}</dt>
      <dd
        className={
          text
            ? "text-foreground line-clamp-2 font-semibold break-words"
            : "font-display text-gold-300 text-2xl font-semibold tabular-nums"
        }
      >
        {value}
      </dd>
      {hint && <dd className="text-muted text-xs">{hint}</dd>}
    </div>
  );
}

function TopSongs({ songs }: { songs: SongStat[] }) {
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const visible = showAll ? songs : songs.slice(0, TOP_SONGS_LIMIT);
  const headingId = `${listId}-heading`;

  return (
    <div className="flex flex-col gap-4">
      <h3 id={headingId} className="text-eyebrow text-gold-400 font-semibold uppercase">
        Top songs
      </h3>
      <ol id={listId} aria-labelledby={headingId} className="flex flex-col gap-2">
        {visible.map((song, index) => (
          <RankRow
            key={song.songId}
            rank={index + 1}
            cover={song.coverUrl}
            album={song.albumTitle}
            title={song.title}
            subtitle={song.albumTitle}
            stat={song}
          />
        ))}
      </ol>
      {songs.length > TOP_SONGS_LIMIT && (
        <div>
          <Button
            variant="outline"
            size="sm"
            aria-expanded={showAll}
            aria-controls={listId}
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll
              ? `Show top ${TOP_SONGS_LIMIT}`
              : `Show all ${formatCount(songs.length)} songs`}
          </Button>
        </div>
      )}
    </div>
  );
}

function TopAlbums({ albums }: { albums: AlbumStat[] }) {
  const headingId = useId();
  return (
    <div className="flex flex-col gap-4">
      <h3 id={headingId} className="text-eyebrow text-gold-400 font-semibold uppercase">
        Top albums
      </h3>
      <ol aria-labelledby={headingId} className="flex flex-col gap-2">
        {albums.map((album, index) => (
          <RankRow
            key={album.albumId}
            rank={index + 1}
            cover={album.coverUrl}
            album={album.title}
            title={album.title}
            subtitle={`${album.releaseYear} · ${album.songsPlayed} of ${album.songCount} songs played`}
            stat={album}
          />
        ))}
      </ol>
    </div>
  );
}

function RankRow({
  rank,
  cover,
  album,
  title,
  subtitle,
  stat,
}: {
  rank: number;
  cover: string | null;
  album: string;
  title: string;
  subtitle: ReactNode;
  stat: { plays: number; msPlayed: number; estimatedMs: number };
}) {
  return (
    <li className="border-border bg-surface-raised/60 flex items-center gap-3 rounded-md border p-2 pr-4">
      <span
        aria-hidden="true"
        className="font-display text-gold-400 w-5 shrink-0 text-center text-sm font-semibold tabular-nums sm:w-7"
      >
        {rank}
      </span>
      <span className="sr-only">Number {rank}:</span>
      <AlbumCover
        src={cover}
        album={album}
        sizes="48px"
        className="size-10 shrink-0 rounded-sm sm:size-12"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-foreground line-clamp-2 font-semibold break-words sm:line-clamp-1">
          {title}
        </span>
        <span className="text-muted truncate text-xs">{subtitle}</span>
      </div>
      <div className="flex shrink-0 flex-col items-end text-right text-xs tabular-nums">
        <span className="text-foreground font-semibold">
          {formatCount(stat.plays)} {plural(stat.plays, "play")}
        </span>
        <span className="text-muted">{formatMinutes(stat)} min</span>
      </div>
    </li>
  );
}
