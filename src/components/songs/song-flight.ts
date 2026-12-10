/*
 * The flight of an opened song (#45), as plain Web Animations on DOM nodes the dialog owns.
 *
 * Open: a copy of the real song card (the "ghost") sits exactly over the card in the grid, lifts,
 * unfolds its bat wings and glides to the middle of the screen while the wings beat. There the
 * wings fold away and the card turns over like a record sleeve: the ghost turns to its edge and
 * the liner-notes panel turns in from the other side.
 * Close: the same, backwards: the panel turns to its edge, the card face turns back in, glides to
 * its spot in the grid and settles into it.
 *
 * Web Animations ignore the global reduced-motion CSS rule; SongDialog checks it and fades instead.
 */

export const OPEN_MS = 2600;
export const CLOSE_MS = 1700;

/** Gentle start and end, no overshoot. */
const SMOOTH = "cubic-bezier(0.45, 0, 0.25, 1)";
const TURN_MS = 380;
const PERSPECTIVE = "perspective(1400px)";
const LIFT = "translateY(-14px) scale(1.07)";
const SHADOW_REST = "0 1px 2px rgb(0 0 0 / 0.4)";
const SHADOW_LIFTED = "0 30px 60px -12px rgb(0 0 0 / 0.85)";

export type FlightParts = {
  dialog: HTMLDialogElement;
  /** The liner-notes panel (with the close button etc.). */
  panel: HTMLElement;
  /** Fixed box placed over the grid card; carries the wings. */
  ghost: HTMLElement;
  /** Inside `ghost`: holds the copy of the card, turns over. */
  ghostFace: HTMLElement;
  wings: [SVGSVGElement | null, SVGSVGElement | null];
};

/** Where the ghost ends up: centred on the panel, as tall as most of it. */
function target(card: DOMRect, panel: DOMRect) {
  const scale = Math.min((panel.height * 0.9) / card.height, (panel.width * 0.6) / card.width, 2.4);
  const dx = panel.left + panel.width / 2 - (card.left + card.width / 2);
  const dy = panel.top + panel.height / 2 - (card.top + card.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${scale})`;
}

/** Puts a fresh, inert copy of the grid card in the ghost, over the real card. */
function placeGhost(parts: FlightParts, card: HTMLElement, rect: DOMRect) {
  const copy = card.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-song-card");
  copy.removeAttribute("data-lifted");
  copy.querySelectorAll("[id], [data-song-open]").forEach((node) => {
    node.removeAttribute("id");
    node.removeAttribute("data-song-open");
  });
  copy.style.width = "100%";
  copy.style.height = "100%";
  parts.ghostFace.replaceChildren(copy);
  Object.assign(parts.ghost.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    display: "block",
  });
}

function hideGhost(parts: FlightParts) {
  parts.ghost.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  parts.ghost.style.display = "none";
  parts.ghostFace.replaceChildren();
}

export function animateBackdrop(
  dialog: HTMLDialogElement,
  opacity: number[],
  duration: number,
  delay = 0,
) {
  try {
    dialog.animate(
      { opacity },
      { duration, delay, easing: "ease-out", fill: "both", pseudoElement: "::backdrop" },
    );
  } catch {
    // Older browsers can't animate ::backdrop; it just appears.
  }
}

/**
 * Slow, heavy wing strokes in 3D: each wing is hinged at the shoulder (the card's side), unfurls
 * from edge-on, takes two long strokes (the wing tilts back in depth and lifts, then forward and
 * down) and folds back behind the card. No quick flapping.
 */
function beatWings(wings: FlightParts["wings"], duration: number) {
  wings.forEach((wing, index) => {
    const turn = index === 0 ? 1 : -1;
    const pose = (depth: number, tilt: number, offset: number, opacity = 1) => ({
      opacity,
      transform: `perspective(900px) rotateY(${depth * turn}deg) rotate(${tilt * turn}deg)`,
      offset,
      easing: SMOOTH,
    });
    wing?.animate(
      [
        pose(88, 18, 0, 0),
        pose(84, 16, 0.06, 1),
        pose(0, -6, 0.3),
        pose(32, 9, 0.5),
        pose(0, -8, 0.68),
        pose(22, 5, 0.82),
        pose(78, 14, 0.95, 0.9),
        pose(88, 18, 1, 0),
      ],
      { duration },
    );
  });
}

/** Card -> middle -> turn over into the panel. Resolves when the panel faces the viewer. */
export function flyOpen(parts: FlightParts, card: HTMLElement, rect: DOMRect): Promise<void> {
  const { ghost, ghostFace, panel } = parts;
  placeGhost(parts, card, rect);
  const end = target(rect, panel.getBoundingClientRect());
  const glideMs = OPEN_MS - 2 * TURN_MS;

  ghost.animate(
    [
      { transform: "none", easing: "ease-out" },
      { transform: LIFT, offset: 0.14, easing: SMOOTH },
      { transform: end },
    ],
    { duration: glideMs, fill: "forwards" },
  );
  ghostFace.animate(
    [
      { transform: `${PERSPECTIVE} rotateY(0deg)`, boxShadow: SHADOW_REST },
      { transform: `${PERSPECTIVE} rotateY(0deg)`, boxShadow: SHADOW_LIFTED, offset: 0.1 },
      { transform: `${PERSPECTIVE} rotateY(0deg)`, boxShadow: SHADOW_LIFTED, offset: 0.78 },
      { transform: `${PERSPECTIVE} rotateY(90deg)`, boxShadow: SHADOW_LIFTED },
    ],
    { duration: glideMs + TURN_MS, easing: "ease-in", fill: "forwards" },
  );
  beatWings(parts.wings, glideMs);
  const turn = panel.animate(
    [
      { transform: `${PERSPECTIVE} rotateY(-90deg)`, opacity: 1 },
      { transform: `${PERSPECTIVE} rotateY(0deg)`, opacity: 1 },
    ],
    { duration: TURN_MS, delay: glideMs + TURN_MS, easing: "ease-out", fill: "backwards" },
  );
  return turn.finished.then(
    () => hideGhost(parts),
    () => hideGhost(parts),
  );
}

/** Panel turns over into the card, which glides back into the grid. */
export function flyClose(parts: FlightParts, card: HTMLElement, rect: DOMRect): Promise<void> {
  const { ghost, ghostFace, panel } = parts;
  placeGhost(parts, card, rect);
  const end = target(rect, panel.getBoundingClientRect());
  panel.animate(
    [{ transform: `${PERSPECTIVE} rotateY(0deg)` }, { transform: `${PERSPECTIVE} rotateY(90deg)` }],
    { duration: TURN_MS, easing: "ease-in", fill: "forwards" },
  );
  ghostFace.animate(
    [
      { transform: `${PERSPECTIVE} rotateY(-90deg)`, boxShadow: SHADOW_LIFTED, easing: "ease-out" },
      { transform: `${PERSPECTIVE} rotateY(0deg)`, boxShadow: SHADOW_LIFTED, offset: 0.25 },
      { transform: `${PERSPECTIVE} rotateY(0deg)`, boxShadow: SHADOW_LIFTED, offset: 0.85 },
      { transform: `${PERSPECTIVE} rotateY(0deg)`, boxShadow: SHADOW_REST },
    ],
    { duration: CLOSE_MS - TURN_MS, delay: TURN_MS, fill: "both" },
  );
  // Glide back, lifted, then set down into the slot.
  const glide = ghost.animate(
    [
      { transform: end, easing: SMOOTH },
      { transform: LIFT, offset: 0.82, easing: "ease-in-out" },
      { transform: "none" },
    ],
    { duration: CLOSE_MS - TURN_MS, delay: TURN_MS, fill: "both" },
  );
  return glide.finished.then(() => undefined);
}

export { hideGhost };
