"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { CloseIcon } from "@/components/icons";
import { Button, Modal, type ButtonProps } from "@/components/ui";
import type { DevActionResult } from "@/lib/dev/errors";

export const disabledLook = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/** Runs a server action; a failed request (offline, deploy in between) becomes an error result. */
export async function runDevAction(
  action: () => Promise<DevActionResult>,
): Promise<DevActionResult> {
  try {
    return await action();
  } catch {
    return {
      status: "error",
      message: "Couldn't reach the server. Check your connection and try again.",
    };
  }
}

const NoticeContext = createContext<((message: string) => void) | null>(null);

/**
 * Success messages of the panel (#34), in one live region at the bottom of the screen. A success
 * refreshes the page's server data, which often removes or swaps the button that was used
 * ("Lift suspension" becomes "Suspend…", "Delete Spotify plays" goes away), so its message can't
 * live next to it. The region sits in the panel layout, so it survives the refresh. Stays until
 * dismissed or replaced. Errors are shown next to the form or button instead.
 */
export function DevNoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(null);
  const show = useCallback((message: string) => setNotice({ id: Date.now(), message }), []);

  return (
    <NoticeContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-40 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6"
      >
        {notice && (
          <div
            key={notice.id}
            className="border-gold-700 bg-ink-900 text-gold-200 shadow-raised pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-sm border px-4 py-3 text-sm"
          >
            <p className="flex-1">{notice.message}</p>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="text-subtle hover:text-foreground -mt-1 -mr-1 cursor-pointer rounded-xs p-1"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
}

/**
 * State for one dev action (#34): pending flag, the last error, and `run`, which shows a success
 * in the panel's notice region and refreshes the page's server data (the user page reads
 * everything per request).
 */
export function useDevAction() {
  const router = useRouter();
  const notify = useContext(NoticeContext);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<DevActionResult | null>(null);

  function run(action: () => Promise<DevActionResult>, onOk?: (result: DevActionResult) => void) {
    if (pending) return;
    startTransition(async () => {
      const next = await runDevAction(action);
      if (next.status === "ok") {
        if (notify) {
          notify(next.message);
          setResult(null);
        } else {
          setResult(next);
        }
        onOk?.(next);
        router.refresh();
      } else {
        setResult(next);
      }
    });
  }

  return { pending, result, setResult, run };
}

export function DevResult({
  result,
  className,
}: {
  result: DevActionResult | null;
  className?: string;
}) {
  if (!result) return null;
  return (
    <FormAlert tone={result.status === "ok" ? "success" : "error"} className={className}>
      <p>{result.message}</p>
    </FormAlert>
  );
}

export type DevConfirm = {
  title: string;
  description?: string;
  /** Extra explanation inside the dialog. */
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
};

/**
 * A button that runs a dev action, optionally after a confirmation dialog (destructive actions),
 * and shows the result underneath. `action` is a server action bound to its arguments.
 */
export function DevActionButton({
  action,
  children,
  confirm,
  variant = "outline",
  size = "sm",
  className,
}: {
  action: () => Promise<DevActionResult>;
  children: ReactNode;
  confirm?: DevConfirm;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const { pending, result, setResult, run } = useDevAction();
  const [open, setOpen] = useState(false);

  function start() {
    if (pending) return;
    setResult(null);
    if (confirm) setOpen(true);
    else run(action);
  }

  return (
    <div className={className}>
      <div className="flex flex-col items-start gap-3">
        <Button
          variant={variant}
          size={size}
          onClick={start}
          aria-disabled={pending}
          className={disabledLook}
        >
          {children}
          {pending && !confirm && <span className="sr-only"> (working…)</span>}
        </Button>
        {!open && <DevResult result={result} className="w-full" />}
      </div>
      {confirm && (
        <Modal
          open={open}
          onClose={() => {
            if (!pending) setOpen(false);
          }}
          title={confirm.title}
          description={confirm.description}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)} aria-disabled={pending}>
                Cancel
              </Button>
              <Button
                variant={confirm.danger ? "danger" : "primary"}
                aria-disabled={pending}
                className={disabledLook}
                onClick={() =>
                  run(action, () => {
                    setOpen(false);
                  })
                }
              >
                {pending ? "Working…" : confirm.confirmLabel}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {confirm.body}
            {result?.status === "error" && <DevResult result={result} />}
          </div>
        </Modal>
      )}
    </div>
  );
}
