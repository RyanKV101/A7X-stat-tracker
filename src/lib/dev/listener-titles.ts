import { LISTENING_RANGES, type ListeningRange } from "@/lib/stats/listening-stats";
import {
  isListenerEmblem,
  LISTENER_TIERS_MAX,
  LISTENER_TIERS_MIN,
  type ListenerEmblem,
  type ListenerTierConfig,
} from "@/lib/stats/listener-title";

import { normalizeContentText } from "./quiz";

/**
 * The listener titles form of the dev panel (#35, add/remove since #38): 3-15 tiers, lowest
 * first, each a name, an emblem colour and minimum minutes per range. Same rules as
 * `dev_save_listener_titles` (which checks them again). Pure.
 */

export const TIER_NAME_MAX = 32;
export const TIER_MINUTES_MAX = 1_000_000;

export type TierDraft = {
  /** Stable key in the form (`t<id>` for saved tiers, `new-<n>` for added ones). */
  key: string;
  /** Null for a tier that isn't saved yet. */
  id: number | null;
  name: string;
  emblem: ListenerEmblem;
  minutes: Record<ListeningRange, string>;
};

export type TierField = `${"name" | "emblem" | ListeningRange}-${string}`;

/** A checked tier, ready for `dev_save_listener_titles`. */
export type TierInput = {
  id: number | null;
  name: string;
  emblem: ListenerEmblem;
  thresholds: Record<ListeningRange, number>;
};

export function toTierDrafts(tiers: readonly ListenerTierConfig[]): TierDraft[] {
  return tiers.map((tier) => ({
    key: `t${tier.id}`,
    id: tier.id,
    name: tier.title,
    emblem: tier.emblem,
    minutes: Object.fromEntries(
      LISTENING_RANGES.map((range) => [range, String(tier.thresholds[range])]),
    ) as Record<ListeningRange, string>,
  }));
}

function parseMinutes(text: string): number | null {
  const value = text.trim().replace(/[ ,.]/g, "");
  return /^\d{1,7}$/.test(value) ? Number(value) : null;
}

/** Minutes for a tier inserted between `below` and `above` (either can be missing), or "". */
function suggestMinutes(below: number | null, above: number | null): string {
  if (below !== null && above !== null) {
    return above - below >= 2 ? String(below + Math.round((above - below) / 2)) : "";
  }
  if (below !== null)
    return below < TIER_MINUTES_MAX ? String(Math.min(below * 2, TIER_MINUTES_MAX)) : "";
  if (above !== null) return above >= 2 ? String(Math.floor(above / 2)) : "";
  return "";
}

/**
 * A new, empty tier to insert at `index` (0 = below the lowest, `drafts.length` = above the top),
 * with minutes halfway between its neighbours where they leave room, and the emblem of the tier
 * below it. `key` must be unique in the form.
 */
export function newTierDraft(drafts: readonly TierDraft[], index: number, key: string): TierDraft {
  const below = drafts[index - 1];
  const above = drafts[index];
  return {
    key,
    id: null,
    name: "",
    emblem: below?.emblem ?? above?.emblem ?? "iron",
    minutes: Object.fromEntries(
      LISTENING_RANGES.map((range) => [
        range,
        suggestMinutes(
          below ? parseMinutes(below.minutes[range]) : null,
          above ? parseMinutes(above.minutes[range]) : null,
        ),
      ]),
    ) as Record<ListeningRange, string>,
  };
}

function hasControl(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || (code >= 127 && code < 160)) return true;
  }
  return false;
}

/** Problem with the number of tiers, or null. */
export function tierCountError(count: number): string | null {
  if (count < LISTENER_TIERS_MIN) return `Keep at least ${LISTENER_TIERS_MIN} tiers.`;
  if (count > LISTENER_TIERS_MAX) return `There can be at most ${LISTENER_TIERS_MAX} tiers.`;
  return null;
}

/** The drafts as tiers (lowest first), or field errors (`count` for the number of tiers). */
export function readTierDrafts(
  drafts: readonly TierDraft[],
):
  | { tiers: TierInput[]; errors: null }
  | { tiers: null; errors: Partial<Record<TierField | "count", string>> } {
  const errors: Partial<Record<TierField | "count", string>> = {};
  const countError = tierCountError(drafts.length);
  if (countError) errors.count = countError;

  const names = new Map<string, number>();
  const tiers: TierInput[] = [];

  drafts.forEach((draft, index) => {
    const name = normalizeContentText(draft.name);
    const key = `name-${draft.key}` as const;
    if (!name) errors[key] = "Give this tier a name.";
    else if ([...name].length > TIER_NAME_MAX)
      errors[key] = `Keep it under ${TIER_NAME_MAX} characters.`;
    else if (hasControl(name)) errors[key] = "Remove the special characters.";
    else if (names.has(name.toLowerCase())) {
      errors[key] = `Tier ${names.get(name.toLowerCase())} already has this name.`;
    } else names.set(name.toLowerCase(), index + 1);

    if (!isListenerEmblem(draft.emblem)) errors[`emblem-${draft.key}`] = "Pick a colour.";

    const thresholds = {} as Record<ListeningRange, number>;
    for (const range of LISTENING_RANGES) {
      const minutes = parseMinutes(draft.minutes[range]);
      if (minutes === null || minutes < 1 || minutes > TIER_MINUTES_MAX) {
        errors[`${range}-${draft.key}`] = "Use a whole number of minutes from 1 to 1,000,000.";
      }
      thresholds[range] = minutes ?? 0;
    }
    tiers.push({ id: draft.id, name, emblem: draft.emblem, thresholds });
  });

  for (const range of LISTENING_RANGES) {
    for (let i = 1; i < tiers.length; i++) {
      const key = `${range}-${drafts[i].key}` as const;
      const min = tiers[i].thresholds[range];
      const below = tiers[i - 1].thresholds[range];
      if (!errors[key] && !errors[`${range}-${drafts[i - 1].key}`] && min <= below) {
        errors[key] = `Must be more than tier ${i}'s ${below.toLocaleString("en-US")}.`;
      }
    }
  }

  return Object.keys(errors).length ? { tiers: null, errors } : { tiers, errors: null };
}

/** The fields of the form in order, for moving focus to the first error. */
export function tierFieldOrder(drafts: readonly TierDraft[]): TierField[] {
  return drafts.flatMap((d) => [
    `name-${d.key}` as const,
    `emblem-${d.key}` as const,
    ...LISTENING_RANGES.map((r) => `${r}-${d.key}` as const),
  ]);
}

export type RemovedTier = {
  id: number;
  title: string;
  /** Special titles on this tier now. */
  specialTitles: number;
  /** Name (as in the form) of the tier they move to, or null when there are none. */
  movesTo: string | null;
};

/**
 * Saved tiers that aren't in the drafts anymore, and where their special titles go. Same rule as
 * `dev_save_listener_titles`: the nearest kept tier below (by the saved order), else the nearest
 * above, else (every saved tier removed) the new tier at the same position.
 */
export function removedTiers(
  saved: readonly ListenerTierConfig[],
  drafts: readonly TierDraft[],
  specialCounts: Readonly<Record<number, number>>,
): RemovedTier[] {
  const keptIds = new Set(drafts.map((d) => d.id).filter((id): id is number => id !== null));
  const kept = saved.filter((tier) => keptIds.has(tier.id));
  const nameOf = (id: number) => drafts.find((d) => d.id === id)?.name.trim() || "the tier";

  return saved
    .filter((tier) => !keptIds.has(tier.id))
    .map((tier) => {
      const specialTitles = specialCounts[tier.id] ?? 0;
      let movesTo: string | null = null;
      if (specialTitles > 0) {
        const below = kept.filter((k) => k.level < tier.level).at(-1);
        const above = kept.find((k) => k.level > tier.level);
        const target = below ?? above;
        movesTo = target
          ? nameOf(target.id)
          : drafts[Math.min(tier.level, drafts.length) - 1]?.name.trim() || "the new tier";
      }
      return { id: tier.id, title: tier.title, specialTitles, movesTo };
    });
}
