import { AlertIcon } from "@/components/icons";
import { Card, EmptyState } from "@/components/ui";
import { requireDev } from "@/lib/dev/access";
import { getDevListenerTiers } from "@/lib/dev/content";
import { formatDevDate } from "@/lib/dev/format";
import { LISTENER_TIERS_MAX, LISTENER_TIERS_MIN } from "@/lib/stats/listener-title";

import { DevTitlesForm } from "./dev-titles-form";

/**
 * `/dev/titles` (#35, owner + devs; mods get a 404): the listener title ladder: names, emblem
 * colours and minimum minutes, and since #38 adding and removing tiers. Render inside the panel
 * gate.
 */
export async function DevTitlesPage() {
  await requireDev();
  const data = await getDevListenerTiers();

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-foreground">Listener titles</h2>
        <p className="text-muted max-w-2xl text-sm">
          Fans earn a title with the minutes they listened in a time range (minimum minutes per
          range below). Add or remove tiers to grow or shrink the ladder ({LISTENER_TIERS_MIN} to{" "}
          {LISTENER_TIERS_MAX}). Renaming a tier also renames special titles that use its name;
          special titles on a removed tier move to the tier below it. Changes show on stats pages
          and profiles right away.
        </p>
        {data?.updatedAt && (
          <p className="text-subtle text-xs">Last changed here {formatDevDate(data.updatedAt)}.</p>
        )}
      </div>
      {data ? (
        <Card className="p-6">
          <DevTitlesForm
            key={`${data.updatedAt ?? "seed"}-${data.tiers.map((t) => t.id).join(".")}`}
            tiers={data.tiers}
            specialCounts={data.specialCounts}
          />
        </Card>
      ) : (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the listener titles"
          description="Something went wrong on our side. Try again in a moment."
        />
      )}
    </section>
  );
}
