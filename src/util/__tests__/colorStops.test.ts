import { describe, expect, it } from 'vite-plus/test';
import { editColorStop, removeColorStop } from '../rgb/colorStops';

const sample = Object.freeze([
  Object.freeze({ hex: '#123456', pos: 0 }),
  Object.freeze({ hex: '#ABCDEF', pos: 25 }),
  Object.freeze({ hex: '#123456', pos: 100, opacity: 0.7 }),
]);

describe('gradient color editing', () => {
  it('keeps editing the same stop when it moves past another color', () => {
    const moved = editColorStop(sample, 2, { pos: 10 })!;
    expect(moved.index).toBe(1);
    expect(moved.colors.map((c) => c.pos)).toEqual([0, 10, 25]);
    const changed = editColorStop(moved.colors, moved.index, {
      hex: '#FFFFFF',
    })!;
    expect(changed.colors).toEqual([
      sample[0],
      { hex: '#FFFFFF', pos: 10, opacity: 0.7 },
      sample[1],
    ]);
    expect(moved.colors[1].hex).toBe('#123456');
    expect(sample[2].pos).toBe(100);
    expect(editColorStop(moved.colors, 1, { pos: 99 })?.index).toBe(2);
  });

  it('distinguishes stops even when their positions and colors coincide', () => {
    const a = { hex: '#DDD', pos: 50 };
    const result = editColorStop([a, a, a], 1, { pos: 50 })!;
    expect(result.index).toBe(1);
    expect(result.colors[1]).not.toBe(a);
  });

  it.each([
    [-1, 0],
    [0, 0],
    [10.123876, 10.124],
    [100, 100],
    [101, 100],
  ])('limits position %s to %s', (input, expected) => {
    const edit = editColorStop(sample, 1, { pos: input })!;
    expect(edit.colors[edit.index].pos).toBe(expected);
  });

  it('ignores empty position fields, invalid numbers and closed pickers', () => {
    for (const pos of [NaN, Infinity, -Infinity])
      expect(editColorStop(sample, 0, { pos })).toBeUndefined();
    for (const index of [-1, 0.1, 3, Infinity, NaN]) {
      expect(editColorStop(sample, index, { hex: '#FAFAFA' })).toBeUndefined();
      expect(removeColorStop(sample, index)).toBeUndefined();
    }
  });

  it('removes only the requested stop and keeps at least one', () => {
    const pair = removeColorStop(sample, 1)!;
    expect(pair).toEqual([sample[0], sample[2]]);
    const one = removeColorStop(pair, 0)!;
    expect(one).toEqual([sample[2]]);
    expect(removeColorStop(one, 0)).toBeUndefined();
  });
});
