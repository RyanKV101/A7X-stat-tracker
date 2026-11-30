import { logOut } from "@/app/auth/actions";
import { LogOutIcon } from "@/components/icons";
import type { ButtonProps } from "@/components/ui";

import { SubmitButton } from "./submit-button";

/** Log-out button (#15): a form posting to the `logOut` server action. */
export function LogOutButton({
  variant = "outline",
  size = "sm",
  className,
}: Pick<ButtonProps, "variant" | "size" | "className">) {
  return (
    <form action={logOut}>
      <SubmitButton variant={variant} size={size} className={className} pendingLabel="Logging out…">
        <LogOutIcon className="size-4" />
        Log out
      </SubmitButton>
    </form>
  );
}
