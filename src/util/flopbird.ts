import { createContextId } from '@qwik.dev/core';

export interface FlopbirdStep {
  /** Element he flies to and points out. Without one he stays home. */
  id?: string;
  description: string;
  /** Section that has to be open for the element to be visible. */
  openItem?: string;
}

export interface FlopbirdStore {
  guide?: { name: string; steps: FlopbirdStep[] };
  /** Index into `guide.steps`. */
  step: number;
}

export const birdStoreContext =
  createContextId<FlopbirdStore>('birdstore-context');

/* Guides the visitor has finished or skipped */
const SEEN_GUIDES_KEY = 'flopbirdGuides';

function seenGuides(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(SEEN_GUIDES_KEY) ?? '[]'
    );
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

export const hasSeenGuide = (name: string) => seenGuides().includes(name);

export function markGuideSeen(name: string) {
  try {
    const seen = new Set(seenGuides()).add(name);
    localStorage.setItem(SEEN_GUIDES_KEY, JSON.stringify([...seen]));
  } catch {
    // Storage is blocked or full: the guide just shows again next time.
  }
}

export function resetGuides() {
  try {
    localStorage.removeItem(SEEN_GUIDES_KEY);
  } catch {
    // Storage is blocked, so nothing was saved either.
  }
}

/**
 * Index of the next step to show, or -1 when the guide is over. Steps about
 * something that isn't on this page are skipped.
 */
export function nextStep(
  steps: FlopbirdStep[],
  current: number,
  exists: (id: string) => boolean
) {
  return steps.findIndex(
    (step, i) => i > current && (!step.id || exists(step.id))
  );
}

/* Movement */
export interface Point {
  x: number;
  y: number;
}

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/** Moves towards a target without ever passing it, however long the frame. */
export function stepTowards(from: Point, to: Point, maxStep: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= maxStep || distance === 0) return { x: to.x, y: to.y };
  const ratio = maxStep / distance;
  return { x: from.x + dx * ratio, y: from.y + dy * ratio };
}

/** Eases towards a value at the same pace on every refresh rate. */
export const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

/* Speech bubble */
export interface BubblePlacement {
  /** Edge of the window the bubble is measured from. */
  side: 'left' | 'right';
  offset: number;
  bottom: number;
}

const EDGE = 16;

/**
 * Puts the bubble beside his head, on the side with more room, and keeps it on
 * screen. Only the corner nearest his head is pinned, so the bubble's width
 * never depends on a measurement that the placement itself changes.
 */
export function placeBubble(
  head: Point,
  bird: { halfWidth: number; top: number },
  viewport: { width: number; height: number },
  bubble: { height: number; minWidth: number },
  /** What he's pointing out, which the bubble shouldn't cover. */
  target?: { top: number; bottom: number }
): BubblePlacement {
  const side = head.x < viewport.width / 2 ? 'left' : 'right';
  const fromSide = side === 'left' ? head.x : viewport.width - head.x;
  const beside = fromSide + bird.halfWidth;
  const fits = beside + bubble.minWidth + EDGE <= viewport.width;

  // No room beside him (phones): go across the screen, above his head.
  const offset = fits ? Math.max(beside, EDGE) : EDGE;
  const highest = bubble.height + EDGE;
  const lowest = Math.max(highest, viewport.height - EDGE);
  let y = clamp(fits ? head.y : bird.top - 8, highest, lowest);
  if (target && y > target.top && y - bubble.height < target.bottom) {
    // Too close to the top of the window to fit above it, so go below.
    const below = target.bottom + EDGE + bubble.height;
    if (below <= lowest) y = below;
  }
  return { side, offset, bottom: viewport.height - y };
}
