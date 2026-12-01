import type { ReactNode } from "react";

/** Numbered how-to steps with gold step numbers (#19 guides). */
export function Steps({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-5">{children}</ol>;
}

export function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden="true"
        className="border-gold-700 bg-gold-900 text-gold-300 font-display flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold"
      >
        {number}
      </span>
      <div className="flex min-w-0 flex-col gap-1 pt-1">
        <p className="text-foreground font-medium">{title}</p>
        {children && <div className="text-muted flex flex-col gap-2 text-sm">{children}</div>}
      </div>
    </li>
  );
}
