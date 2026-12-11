"use client";

import Link from "@/components/link";
import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from "react";

import { saveTeamRole, searchTeamCandidates } from "@/app/dev/team-actions";
import { AlertIcon, CheckIcon, CloseIcon, EditIcon } from "@/components/icons";
import { Avatar, Badge, Button, Card, EmptyState, Input, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import { devProfileHref } from "@/lib/dev/paths";
import {
  canRevokeRole,
  grantableRoles,
  NO_STAFF_ROLE,
  STAFF_ROLE_DESCRIPTIONS,
  STAFF_ROLE_LABELS,
  teamRoleBlock,
  type StaffRole,
  type TeamRoleChoice,
} from "@/lib/dev/roles";
import type { DevProfileSearchResult } from "@/lib/dev/search";
import { FAN_QUERY_MAX, FAN_QUERY_MIN, normalizeFanQuery } from "@/lib/social/search-query";

import { DevResult, disabledLook, useDevAction } from "./dev-action";

/** A team member as the server passes it (`since` is already formatted). */
export type TeamRow = {
  userId: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  role: StaffRole;
  /** "Site owner" or "Since <date> · by @<name>". */
  since: string;
};

/** The user whose role is being edited (picked from the search or the team list). */
type PickedUser = {
  id: string;
  username: string;
  nickname: string | null;
  avatarUrl: string | null;
  verified: boolean;
  suspended: boolean;
};

const SEARCH_DELAY_MS = 300;

/**
 * `/dev/team` (#43): for the owner and head mods a search-as-you-type to find anyone, and role
 * cards (the roles they may give + "No role") for the picked user; the team list below opens the
 * same cards. Everyone else only sees the list. Roles are read from `team`, which the page
 * refreshes after every save, so the cards and badges always show the current role.
 */
export function DevTeamManager({
  actor,
  viewerId,
  team,
}: {
  actor: StaffRole;
  viewerId: string | null;
  team: TeamRow[] | null;
}) {
  const manages = grantableRoles(actor).length > 0;
  const [picked, setPicked] = useState<PickedUser | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const editorHeading = useRef<HTMLHeadingElement>(null);

  // Focus moves to the role cards once they're rendered (pattern from #35/#36).
  useEffect(() => {
    if (focusRequest > 0) editorHeading.current?.focus();
  }, [focusRequest]);

  function roleOf(userId: string, fallback: StaffRole | null = null): StaffRole | null {
    if (!team) return fallback;
    return team.find((member) => member.userId === userId)?.role ?? null;
  }

  function open(user: PickedUser) {
    setPicked(user);
    setFocusRequest((n) => n + 1);
  }

  return (
    <div className="flex flex-col gap-6">
      {manages && (
        <Card className="flex flex-col gap-5 p-6">
          <h3 className="text-foreground text-sm font-semibold">
            Add to the team or change a role
          </h3>
          <TeamSearch
            viewerId={viewerId}
            pickedId={picked?.id ?? null}
            roleOf={roleOf}
            onPick={open}
          />
          {picked && (
            <RoleEditor
              key={picked.id}
              user={picked}
              current={roleOf(picked.id)}
              actor={actor}
              isSelf={picked.id === viewerId}
              headingRef={editorHeading}
              onClose={() => setPicked(null)}
            />
          )}
        </Card>
      )}

      {!team ? (
        <EmptyState
          icon={<AlertIcon />}
          title="Couldn't load the team"
          description="Something went wrong, or your role was changed. Try again in a moment."
        />
      ) : (
        <section aria-labelledby="dev-team-list-heading" className="flex flex-col gap-3">
          <h3 id="dev-team-list-heading" className="text-foreground text-sm font-semibold">
            Current team
          </h3>
          <Card>
            <ul aria-label="Team members" className="divide-border divide-y">
              {team.map((member) => {
                const isSelf = member.userId === viewerId;
                const changeable = canRevokeRole(actor, member.role, isSelf);
                return (
                  <li key={member.userId}>
                    {changeable ? (
                      <button
                        type="button"
                        onClick={() =>
                          open({
                            id: member.userId,
                            username: member.username,
                            nickname: member.nickname,
                            avatarUrl: member.avatarUrl,
                            // Team members are always verified and never suspended (#34).
                            verified: true,
                            suspended: false,
                          })
                        }
                        aria-current={picked?.id === member.userId ? "true" : undefined}
                        className={cn(
                          "group hover:bg-surface-raised flex w-full cursor-pointer items-center gap-3 px-4 py-4 text-left transition-colors sm:px-6",
                          "focus-visible:shadow-glow-gold focus-visible:outline-none",
                          "aria-[current=true]:bg-surface-raised",
                        )}
                      >
                        <MemberSummary member={member} isSelf={isSelf} />
                        <span className="text-subtle group-hover:text-gold-300 hidden shrink-0 items-center gap-1 text-xs transition-colors sm:flex">
                          <EditIcon aria-hidden="true" className="size-3.5" />
                          Change role
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-4 sm:px-6">
                        <MemberSummary member={member} isSelf={isSelf} linked />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}

function MemberSummary({
  member,
  isSelf,
  linked = false,
}: {
  member: TeamRow;
  isSelf: boolean;
  /** Name links to their page (rows that don't open the role cards). */
  linked?: boolean;
}) {
  const name = member.nickname || member.username;
  return (
    <>
      <Avatar name={name} src={member.avatarUrl} size="md" />
      <span className="flex min-w-0 flex-1 flex-col">
        {linked ? (
          <Link
            href={devProfileHref(member.userId)}
            className="text-foreground hover:text-gold-300 self-start truncate font-semibold transition-colors"
          >
            {name}
          </Link>
        ) : (
          <span className="text-foreground group-hover:text-gold-300 truncate font-semibold transition-colors">
            {name}
          </span>
        )}
        <span className="text-muted truncate text-sm">@{member.username}</span>
        <span className="text-subtle text-xs">{member.since}</span>
      </span>
      <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        {isSelf && <Badge variant="outline">You</Badge>}
        <RoleBadge role={member.role} />
      </span>
    </>
  );
}

function RoleBadge({ role }: { role: StaffRole }) {
  return (
    <Badge variant={role === "owner" || role === "dev" ? "gold" : "default"}>
      {STAFF_ROLE_LABELS[role]}
    </Badge>
  );
}

type SearchState =
  | { status: "idle" }
  | { status: "too-short" }
  | { status: "loading"; previous: DevProfileSearchResult | null }
  | DevProfileSearchResult;

/** Search-as-you-type over all profiles (`dev_search_profiles`); a result opens the role cards. */
function TeamSearch({
  viewerId,
  pickedId,
  roleOf,
  onPick,
}: {
  viewerId: string | null;
  pickedId: string | null;
  roleOf: (userId: string, fallback?: StaffRole | null) => StaffRole | null;
  onPick: (user: PickedUser) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ status: "idle" });
  // Results fold away once someone is picked, so the role cards sit right under the search.
  const [collapsed, setCollapsed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  function change(value: string) {
    setQuery(value);
    setCollapsed(false);
    clearTimeout(timer.current);
    const request = ++latest.current;
    const normalized = normalizeFanQuery(value);
    if (!normalized) {
      setState({ status: "idle" });
      return;
    }
    if ([...normalized].length < FAN_QUERY_MIN) {
      setState({ status: "too-short" });
      return;
    }
    setState((current) => ({
      status: "loading",
      previous:
        current.status === "loading"
          ? current.previous
          : current.status === "ok" || current.status === "error"
            ? current
            : null,
    }));
    timer.current = setTimeout(async () => {
      let next: DevProfileSearchResult;
      try {
        next = await searchTeamCandidates(normalized);
      } catch {
        next = { status: "error", query: normalized };
      }
      // Only the newest search may show its results.
      if (request === latest.current) setState(next);
    }, SEARCH_DELAY_MS);
  }

  const shown = state.status === "loading" ? state.previous : state;
  let summary = "";
  if (state.status === "too-short") summary = `Type at least ${FAN_QUERY_MIN} characters.`;
  else if (state.status === "loading") summary = "Searching…";
  else if (state.status === "error") summary = "Couldn't search right now. Try again in a moment.";
  else if (state.status === "ok") {
    summary =
      state.total === 0
        ? `Nobody matches “${state.query}”.`
        : state.total > state.entries.length
          ? `Showing the top ${state.entries.length} of ${state.total.toLocaleString("en-US")}. Type more to narrow it down.`
          : `${state.total} ${state.total === 1 ? "user" : "users"} found.`;
  }

  return (
    <div role="search" className="flex flex-col gap-3">
      <Input
        id={`${id}-query`}
        type="search"
        label="Username or nickname"
        hint="Results show up as you type. Pick someone to see their role."
        value={query}
        onChange={(event) => change(event.target.value)}
        maxLength={FAN_QUERY_MAX + 10}
        autoComplete="off"
        spellCheck={false}
      />
      <p role="status" className={cn("text-muted text-sm", (!summary || collapsed) && "sr-only")}>
        {collapsed ? "" : summary}
      </p>
      {!collapsed && shown?.status === "ok" && shown.entries.length > 0 && (
        <ul
          aria-label="Search results"
          aria-busy={state.status === "loading"}
          className={cn(
            "border-border divide-border divide-y rounded-sm border",
            state.status === "loading" && "opacity-60",
          )}
        >
          {shown.entries.map((entry) => {
            const name = entry.nickname || entry.username;
            const role = roleOf(entry.id, entry.role);
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => {
                    setCollapsed(true);
                    onPick({
                      id: entry.id,
                      username: entry.username,
                      nickname: entry.nickname,
                      avatarUrl: entry.avatarUrl,
                      verified: entry.verified,
                      suspended: entry.suspended,
                    });
                  }}
                  aria-current={pickedId === entry.id ? "true" : undefined}
                  className={cn(
                    "group hover:bg-surface-raised flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors",
                    "focus-visible:shadow-glow-gold focus-visible:outline-none",
                    "aria-[current=true]:bg-surface-raised",
                  )}
                >
                  <Avatar name={name} src={entry.avatarUrl} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-foreground group-hover:text-gold-300 truncate text-sm font-semibold transition-colors">
                      {name}
                    </span>
                    <span className="text-muted truncate text-xs">@{entry.username}</span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {entry.id === viewerId && <Badge variant="outline">You</Badge>}
                    {role && <RoleBadge role={role} />}
                    {entry.suspended && <Badge variant="crimson">Suspended</Badge>}
                    {!entry.verified && <Badge variant="crimson">Unverified</Badge>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Role cards for one user (#43): the roles the caller may give plus "No role", current one
 * preselected. "No role" asks to confirm. Blocked cases (yourself, the owner, a role out of
 * reach, unverified or suspended) show why instead of the cards.
 */
function RoleEditor({
  user,
  current,
  actor,
  isSelf,
  headingRef,
  onClose,
}: {
  user: PickedUser;
  current: StaffRole | null;
  actor: StaffRole;
  isSelf: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onClose: () => void;
}) {
  const id = useId();
  const name = user.nickname || user.username;
  const currentChoice: TeamRoleChoice = current ?? NO_STAFF_ROLE;
  const [choice, setChoice] = useState<TeamRoleChoice>(currentChoice);
  // After a save the page refreshes with the new role: start from it again.
  const [seen, setSeen] = useState(currentChoice);
  if (seen !== currentChoice) {
    setSeen(currentChoice);
    setChoice(currentChoice);
  }
  const [confirming, setConfirming] = useState(false);
  const { pending, result, setResult, run } = useDevAction();

  const block = teamRoleBlock(actor, {
    role: current,
    isSelf,
    verified: user.verified,
    suspended: user.suspended,
  });
  const choices: TeamRoleChoice[] = [...grantableRoles(actor), NO_STAFF_ROLE];
  const unchanged = choice === currentChoice;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || unchanged) return;
    setResult(null);
    if (choice === NO_STAFF_ROLE) setConfirming(true);
    else run(() => saveTeamRole(user.id, choice));
  }

  return (
    <div className="border-border flex flex-col gap-4 border-t pt-5">
      <div className="flex items-start gap-3">
        <Avatar name={name} src={user.avatarUrl} size="md" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h4
            ref={headingRef}
            tabIndex={-1}
            className="text-foreground truncate font-semibold focus-visible:outline-none"
          >
            Role of {name}
          </h4>
          <span className="text-muted truncate text-sm">
            @{user.username} ·{" "}
            {current ? `Now ${STAFF_ROLE_LABELS[current].toLowerCase()}` : "Not on the team"}
          </span>
          <Link
            href={devProfileHref(user.id)}
            className="text-gold-300 self-start text-xs font-semibold hover:underline focus-visible:underline"
          >
            Open their page
          </Link>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          aria-label={`Close the role of ${name}`}
        >
          <CloseIcon className="size-4" />
        </Button>
      </div>

      {block ? (
        <p className="text-muted border-border rounded-sm border border-dashed px-4 py-3 text-sm">
          {block}
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset>
            <legend className="text-foreground mb-2 text-sm font-medium">Role</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {choices.map((value) => (
                <label
                  key={value}
                  className={cn(
                    "group relative flex cursor-pointer flex-col gap-1 rounded-sm border px-4 py-3 transition-colors",
                    "border-border-strong bg-ink-950 hover:border-bone-400",
                    "has-checked:border-gold-400 has-checked:bg-surface-raised",
                    "has-focus-visible:shadow-glow-gold",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-role`}
                    value={value}
                    checked={choice === value}
                    onChange={() => {
                      setChoice(value);
                      setResult(null);
                    }}
                    className="sr-only"
                  />
                  <span className="text-foreground flex items-center gap-2 pr-5 text-sm font-semibold">
                    {value === NO_STAFF_ROLE ? "No role" : STAFF_ROLE_LABELS[value]}
                    {value === currentChoice && <Badge variant="outline">Current</Badge>}
                  </span>
                  <span className="text-muted text-xs">
                    {value === NO_STAFF_ROLE
                      ? current
                        ? "Takes them off the team. They lose the panel right away."
                        : "Not on the team."
                      : STAFF_ROLE_DESCRIPTIONS[value]}
                  </span>
                  <CheckIcon
                    aria-hidden="true"
                    className="text-gold-300 invisible absolute top-3 right-3 size-4 group-has-checked:visible"
                  />
                </label>
              ))}
            </div>
          </fieldset>
          {result && !confirming && <DevResult result={result} />}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant={choice === NO_STAFF_ROLE && !unchanged ? "danger" : "primary"}
              aria-disabled={pending || unchanged}
              aria-describedby={unchanged ? `${id}-unchanged` : undefined}
              className={disabledLook}
            >
              {pending
                ? "Saving…"
                : choice === NO_STAFF_ROLE && !unchanged
                  ? "Remove role"
                  : "Save"}
            </Button>
            {unchanged && (
              <span id={`${id}-unchanged`} className="text-subtle text-xs">
                Pick another card to change their role.
              </span>
            )}
          </div>
        </form>
      )}

      {current && (
        <Modal
          open={confirming}
          onClose={() => {
            if (!pending) setConfirming(false);
          }}
          title={`Remove ${name} from the team?`}
          description={`They lose the ${STAFF_ROLE_LABELS[current].toLowerCase()} role and the ${current === "dev" ? "Dev" : "Mod"} panel right away.`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)} aria-disabled={pending}>
                Cancel
              </Button>
              <Button
                variant="danger"
                aria-disabled={pending}
                className={disabledLook}
                onClick={() =>
                  run(
                    () => saveTeamRole(user.id, NO_STAFF_ROLE),
                    () => setConfirming(false),
                  )
                }
              >
                {pending ? "Working…" : "Remove role"}
              </Button>
            </>
          }
        >
          {result?.status === "error" && <DevResult result={result} />}
        </Modal>
      )}
    </div>
  );
}
