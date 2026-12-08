import type { ReactNode } from "react";

import { Card } from "@/components/ui";

/** A titled section of the user page, with an anchor for the in-page nav. */
export function DevSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} id={id} className="scroll-mt-24">
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-col gap-1">
          <h2 id={`${id}-heading`} className="text-h3 text-foreground">
            {title}
          </h2>
          {description && <p className="text-muted max-w-2xl text-sm">{description}</p>}
        </div>
        {children}
      </Card>
    </section>
  );
}
