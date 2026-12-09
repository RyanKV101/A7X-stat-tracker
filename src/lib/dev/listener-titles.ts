import { LISTENING_RANGES, type ListeningRange } from "@/lib/stats/listening-stats";
import type { ListenerTierConfig } from "@/lib/stats/listener-title";

import { normalizeContentText } from "./quiz";

/**
 * The listener titles form of the dev panel (#35): 8 tiers, each a name and minimum minutes per
 * range. Same rules as `dev_update_listener_titles` (which checks them again). Pure.
 */

export const TIER_NAME_MAX = 32;
export const TIER_MINUTES_MAX = 1_000_000;

export type TierDraft = {
  level: number;
  name: string;
  minutes: Record<ListeningRange, string>;
};

export type TierField = `name-${number}` | `${ListeningRange}-${number}`;

export function toTierDrafts(tiers: readonly ListenerTierConfig[]): TierDraft[] {
  return tiers.map((tier) => ({
    level: tier.level,
    name: tier.title,
    minutes: Object.fromEntries(
      LISTENING_RANGES.map((range) => [range, String(tier.thresholds[range])]),
    ) as Record<ListeningRange, string>,
  }));
}

function parseMinutes(text: string): number | null {
  const value = text.trim().replace(/[ ,.]/g, "");
  return /^\d{1,7}$/.test(value) ? Number(value) : null;
}

function hasControl(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || (code >= 127 && code < 160)) return true;
  }
  return false;
}

/** The drafts as tiers, or field errors. */
export function readTierDrafts(
  drafts: readonly TierDraft[],
):
  | { tiers: ListenerTierConfig[]; errors: null }
  | { tiers: null; errors: Partial<Record<TierField, string>> } {
  const errors: Partial<Record<TierField, string>> = {};
  const names = new Map<string, number>();
  const tiers: ListenerTierConfig[] = [];

  for (const draft of drafts) {
    const name = normalizeContentText(draft.name);
    const key = `name-${draft.level}` as const;
    if (!name) errors[key] = "Give this tier a name.";
    else if ([...name].length > TIER_NAME_MAX)
      errors[key] = `Keep it under ${TIER_NAME_MAX} characters.`;
    else if (hasControl(name)) errors[key] = "Remove the special characters.";
    else if (names.has(name.toLowerCase())) {
      errors[key] = `Tier ${names.get(name.toLowerCase())} already has this name.`;
    } else names.set(name.toLowerCase(), draft.level);

    const thresholds = {} as Record<ListeningRange, number>;
    for (const range of LISTENING_RANGES) {
      const minutes = parseMinutes(draft.minutes[range]);
      if (minutes === null || minutes < 1 || minutes > TIER_MINUTES_MAX) {
        errors[`${range}-${draft.level}`] = "Use a whole number of minutes from 1 to 1,000,000.";
      }
      thresholds[range] = minutes ?? 0;
    }
    tiers.push({ level: draft.level, title: name, thresholds });
  }

  for (const range of LISTENING_RANGES) {
    for (let i = 1; i < tiers.length; i++) {
      const key = `${range}-${tiers[i].level}` as const;
      const min = tiers[i].thresholds[range];
      const below = tiers[i - 1].thresholds[range];
      if (!errors[key] && !errors[`${range}-${tiers[i - 1].level}`] && min <= below) {
        errors[key] =
          `Must be more than tier ${tiers[i - 1].level}'s ${below.toLocaleString("en-US")}.`;
      }
    }
  }

  return Object.keys(errors).length ? { tiers: null, errors } : { tiers, errors: null };
}
