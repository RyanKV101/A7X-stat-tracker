import Link from "@/components/link";
import { connection } from "next/server";

import { CalendarIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import {
  amsterdamDay,
  anniversariesOn,
  anniversaryText,
  isTributeDay,
  TRIBUTE,
  type Anniversary,
} from "@/lib/dates-that-matter";
import { loadDatedReleases } from "@/lib/release-dates";
import { loadSiteSettings } from "@/lib/site-settings";

import { VigilThemeToggle } from "./vigil-theme-toggle";

/** "Nightmare came out 16 years ago today." with the title linking to its songs. */
function AnniversaryList({ anniversaries }: { anniversaries: Anniversary[] }) {
  return (
    <ul aria-label="On this day" className="flex flex-col gap-2">
      {anniversaries.map(({ slug, title, years }) => (
        <li key={slug} className="text-muted flex items-start gap-2.5 text-sm">
          <CalendarIcon className="text-gold-400 mt-0.5 size-4 shrink-0" />
          <span>
            <Link
              href={`/songs?album=${slug}`}
              className="text-gold-300 font-semibold hover:underline focus-visible:underline"
            >
              {title}
            </Link>{" "}
            {anniversaryText(years)}.
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The 28 December tribute to The Rev (#47): quiet, no glow, text from `TRIBUTE`, with a button
 * that switches the site to the "Vigil" theme for the rest of the day.
 */
function Tribute() {
  return (
    <section
      aria-labelledby="tribute-heading"
      className="border-gold-700 flex flex-col gap-2 border-l-2 py-1 pl-5"
    >
      <p className="text-eyebrow text-gold-400 font-semibold uppercase">{TRIBUTE.eyebrow}</p>
      <h2 id="tribute-heading" className="font-display text-h3 text-foreground">
        {TRIBUTE.title}
      </h2>
      <p className="text-muted leading-relaxed">{TRIBUTE.text}</p>
      <VigilThemeToggle />
    </section>
  );
}

/**
 * Dates that matter (#47) for today in Amsterdam: on the home page the tribute on 28 December and
 * the album anniversaries, on the songs page only the anniversaries. Nothing on other days or
 * while the anniversaries switch is off. Reads the date per request, so render it inside
 * `<Suspense>` (the rest of the page stays static).
 */
export async function DatesThatMatter({
  page,
  className,
}: {
  page: "home" | "songs";
  className?: string;
}) {
  await connection();
  const [settings, releases] = await Promise.all([loadSiteSettings(), loadDatedReleases()]);
  if (!settings.anniversariesEnabled) return null;

  const today = amsterdamDay(new Date());
  const tribute = page === "home" && isTributeDay(today);
  const anniversaries = anniversariesOn(today, releases);
  if (!tribute && anniversaries.length === 0) return null;

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      {tribute && <Tribute />}
      {anniversaries.length > 0 && <AnniversaryList anniversaries={anniversaries} />}
    </div>
  );
}
