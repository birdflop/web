import { describe, expect, it } from 'vite-plus/test';
import {
  damp,
  FlopbirdStep,
  nextStep,
  placeBubble,
  stepTowards,
} from '../flopbird';
import { flopbirdGuides } from '../flopbirdGuides';

describe('stepTowards', () => {
  const from = { x: 0, y: 0 };
  const to = { x: 30, y: 40 };

  it('moves along the line to the target', () => {
    expect(stepTowards(from, to, 25)).toEqual({ x: 15, y: 20 });
  });

  it('lands on the target instead of flying past it after a long pause', () => {
    expect(stepTowards(from, to, 100_000)).toEqual(to);
  });

  it('stays put when it is already there', () => {
    expect(stepTowards(to, to, 0)).toEqual(to);
  });
});

describe('damp', () => {
  it('covers the same ground at any refresh rate', () => {
    const run = (fps: number) => {
      let value = 0;
      for (let i = 0; i < fps; i++) value = damp(value, 1, 3, 1 / fps);
      return value;
    };
    expect(run(144)).toBeCloseTo(run(30), 10);
  });

  it('never overshoots', () => {
    expect(damp(0, 1, 6, 1000)).toBeLessThanOrEqual(1);
  });
});

describe('nextStep', () => {
  const steps: FlopbirdStep[] = [
    { description: 'hi' },
    { id: 'input', description: 'type' },
    { id: 'length', description: 'only on Animated TAB' },
    { id: 'output', description: 'copy' },
    { description: 'bye' },
  ];
  const onPage = (...ids: string[]) => {
    return (id: string) => ids.includes(id);
  };

  it('skips steps about things the page does not have', () => {
    const exists = onPage('input', 'output');
    expect(nextStep(steps, 0, exists)).toBe(1);
    expect(nextStep(steps, 1, exists)).toBe(3);
  });

  it('keeps steps without an element, and ends after the last one', () => {
    expect(nextStep(steps, 0, onPage())).toBe(4);
    expect(nextStep(steps, 4, onPage())).toBe(-1);
  });
});

describe('placeBubble', () => {
  const bird = { halfWidth: 30, top: 0 };
  const bubble = { height: 150, minWidth: 336 };
  const desktop = { width: 1280, height: 800 };

  it('sits on the side of his head with more room, without covering him', () => {
    expect(placeBubble({ x: 1240, y: 700 }, bird, desktop, bubble)).toEqual({
      side: 'right',
      offset: 70,
      bottom: 100,
    });
    expect(placeBubble({ x: 200, y: 400 }, bird, desktop, bubble)).toEqual({
      side: 'left',
      offset: 230,
      bottom: 400,
    });
  });

  it('stays below the top of the window', () => {
    const { bottom } = placeBubble({ x: 640, y: 20 }, bird, desktop, bubble);
    expect(desktop.height - bottom - bubble.height).toBe(16);
  });

  it('goes below the target when it does not fit above it', () => {
    const target = { top: 84, bottom: 132 };
    const at = { x: 1100, y: 60 };
    const { bottom } = placeBubble(at, bird, desktop, bubble, target);
    expect(desktop.height - bottom - bubble.height).toBe(148);
  });

  it('goes above him when there is no room beside him', () => {
    const phone = { width: 390, height: 844 };
    const at = { ...bird, top: 440 };
    expect(placeBubble({ x: 195, y: 460 }, at, phone, bubble)).toEqual({
      side: 'right',
      offset: 16,
      bottom: 844 - 432,
    });
  });
});

describe('guides', () => {
  const guides = Object.entries(flopbirdGuides);

  it.each(guides)(
    '%s says hello and goodbye from his corner',
    (path, steps) => {
      expect(path).toMatch(/^\/.+\/$/);
      expect(steps?.[0].id).toBeUndefined();
      expect(steps?.at(-1)?.id).toBeUndefined();
      expect(steps?.some((step) => step.id)).toBe(true);
    }
  );
});
