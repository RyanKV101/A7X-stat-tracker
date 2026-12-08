"use client";

import { useId, useState, type FormEvent } from "react";

import { grantRole } from "@/app/dev/team-actions";
import { Button, Card, Input, Select } from "@/components/ui";
import { STAFF_ROLE_LABELS, type StaffRole } from "@/lib/dev/roles";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

/**
 * "Add to the team" (#34): username + role. Giving someone who's already on the team another role
 * changes their role. The owner sees dev, head mod and mod; a head mod only mod.
 */
export function DevGrantRoleForm({ roles }: { roles: StaffRole[] }) {
  const id = useId();
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<StaffRole>(roles[roles.length - 1] ?? "mod");
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const { pending, result, setResult, run } = useDevAction();
  const usernameId = `${id}-username`;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!username.trim().replace(/^@+/, "")) {
      setUsernameError("Enter their username.");
      document.getElementById(usernameId)?.focus();
      return;
    }
    run(
      () => grantRole(username, role),
      () => setUsername(""),
    );
  }

  const fieldError =
    result?.status === "error" && result.field === "username" ? result.message : undefined;

  return (
    <Card className="p-6">
      <form
        onSubmit={submit}
        noValidate
        aria-label="Add to the team"
        className="flex flex-col gap-4"
      >
        <h3 className="text-foreground text-sm font-semibold">Add to the team or change a role</h3>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <Input
            id={usernameId}
            label="Username"
            hint="Their exact username. Only verified accounts can join."
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              setUsernameError(null);
              if (result) setResult(null);
            }}
            error={usernameError ?? fieldError}
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
          />
          <Select
            id={`${id}-role`}
            label="Role"
            value={role}
            onChange={(event) => setRole(event.target.value as StaffRole)}
            options={roles.map((value) => ({ value, label: STAFF_ROLE_LABELS[value] }))}
          />
        </div>
        {result && !fieldError && <DevResult result={result} />}
        <div>
          <Button type="submit" aria-disabled={pending} className={disabledLook}>
            {pending ? "Saving…" : "Give role"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
