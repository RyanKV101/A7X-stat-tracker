import Link from "@/components/link";

import { AlertIcon } from "@/components/icons";
import { buttonClasses, Card, EmptyState, Skeleton } from "@/components/ui";

/** Shared by the settings pages (#37) when loading the account or profile failed. Never redirects. */
export function SettingsLoadError({ what = "your settings" }: { what?: string }) {
  return (
    <EmptyState
      icon={<AlertIcon />}
      title={`Couldn't load ${what}`}
      description="Something went wrong on our side. Please try again in a moment."
      action={
        <Link href="/profile" className={buttonClasses({ variant: "outline" })}>
          Back to my profile
        </Link>
      }
    />
  );
}

/** Placeholder cards while a settings page streams in; `cards` = rows per card. */
export function SettingsSkeleton({ cards }: { cards: number[] }) {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      {cards.map((rows, index) => (
        <Card key={index} className="flex flex-col gap-5 p-6">
          <Skeleton className="h-6 w-40" />
          {Array.from({ length: rows }, (_, row) => (
            <Skeleton key={row} className="h-10" />
          ))}
          <Skeleton className="h-10 w-40" />
        </Card>
      ))}
    </div>
  );
}
