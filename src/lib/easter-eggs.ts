/**
 * Hidden words and codes (#46). Typing one of these anywhere on the site (outside form fields)
 * starts a short effect. Nothing in the UI points to them; add or change triggers here only.
 *
 * Words are matched without spaces and case-insensitively, so "bat country", "Bat Country" and
 * "batcountry" all work. Keys are `KeyboardEvent.key` values, lowercased.
 */

/** What a trigger does. The effects themselves live in `EasterEggs` and `EmberBackground`. */
export type EggEffect =
  /** The site goes dark for a moment, a vignette closes in and opens again. */
  | "nightmare"
  /** The embers become a swarm that sweeps across the screen. */
  | "swarm"
  /** Headings flash gold and the embers rise faster. */
  | "king"
  /** A burst of gold embers shoots up from the bottom. */
  | "burst";

export type EasterEgg = {
  id: string;
  keys: readonly string[];
  effect: EggEffect;
  /** How long the effect lasts. Keep it short: effects never block the page. */
  durationMs: number;
};

const word = (text: string): string[] => [...text.replace(/\s+/g, "").toLowerCase()];

export const EASTER_EGGS: readonly EasterEgg[] = [
  { id: "nightmare", keys: word("nightmare"), effect: "nightmare", durationMs: 4500 },
  { id: "bat-country", keys: word("bat country"), effect: "swarm", durationMs: 5000 },
  { id: "hail-to-the-king", keys: word("hail to the king"), effect: "king", durationMs: 4000 },
  {
    id: "konami",
    keys: [
      "arrowup",
      "arrowup",
      "arrowdown",
      "arrowdown",
      "arrowleft",
      "arrowright",
      "arrowleft",
      "arrowright",
      "b",
      "a",
    ],
    effect: "burst",
    durationMs: 3500,
  },
];

/** Window event fired when a trigger is typed (`detail`: `EggEventDetail`). */
export const EGG_EVENT = "a7x:easter-egg";

export type EggEventDetail = { effect: EggEffect; durationMs: number };

/** Longest trigger: the key buffer never needs to hold more than this. */
export const MAX_EGG_KEYS = Math.max(...EASTER_EGGS.map((egg) => egg.keys.length));

/** A pause longer than this between two keys starts over. */
export const EGG_KEY_GAP_MS = 1500;

/**
 * The token a key adds to the buffer: a letter or digit, or an arrow key. Spaces and every other
 * key (Shift, Tab, ...) are skipped, so they neither count nor break a word.
 */
export function eggKeyToken(key: string): string | null {
  const token = key.toLowerCase();
  if (/^[a-z0-9]$/.test(token)) return token;
  if (token === "arrowup" || token === "arrowdown" || token === "arrowleft") return token;
  if (token === "arrowright") return token;
  return null;
}

/** The trigger the buffer ends with, if any. */
export function matchEasterEgg(buffer: readonly string[]): EasterEgg | null {
  for (const egg of EASTER_EGGS) {
    const { keys } = egg;
    if (buffer.length < keys.length) continue;
    const offset = buffer.length - keys.length;
    if (keys.every((key, i) => buffer[offset + i] === key)) return egg;
  }
  return null;
}
