import type { ReactNode } from "react";

import { Card, CardContent, Skeleton } from "@/components/ui";

/** Card that holds an account form, so all auth pages look the same (#15). */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <Card>
      <CardContent className="p-6 sm:p-8">{children}</CardContent>
    </Card>
  );
}

/** Placeholder while an auth page checks whether you're already logged in. */
export function AuthFormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <AuthCard>
      <div className="flex flex-col gap-5" role="status">
        <span className="sr-only">Loading…</span>
        {Array.from({ length: fields }, (_, index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
        <Skeleton className="h-12 w-full" />
      </div>
    </AuthCard>
  );
}
