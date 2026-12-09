import type { Metadata } from "next";
import { Suspense } from "react";

import { DevAuditLog } from "@/components/dev/dev-audit-log";
import { Skeleton } from "@/components/ui";
import { parseAuditQuery } from "@/lib/dev/audit";

export const metadata: Metadata = { title: "Audit log · Dev panel" };

/** `/dev/audit` (#36, owner + devs): `?actor=&action=&user=&before=`. */
export default function DevAuditRoute({ searchParams }: PageProps<"/dev/audit">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <AuditFromParams searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditFromParams({
  searchParams,
}: {
  searchParams: PageProps<"/dev/audit">["searchParams"];
}) {
  return <DevAuditLog query={parseAuditQuery(await searchParams)} />;
}
