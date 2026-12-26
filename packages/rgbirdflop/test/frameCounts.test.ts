import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  ANIMATION_STYLES,
  animTABDefaults,
  ColorAnimatedGradient,
  generateAnimTABFrames,
  rgbDefaults,
} from '../src';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TAB frame counts', () => {
  it.each(Object.values(ANIMATION_STYLES))(
    'exports one usable frame for a single character in style %i',
    (type) => {
      const result = generateAnimTABFrames(
        { ...rgbDefaults, text: 'X' },
        { ...animTABDefaults, type }
      );
      expect(result.OutputArray).toHaveLength(1);
      expect(result.OutputArray[0]).toContain('X');
      expect(result.frames).toEqual([['54DAF4']]);
    }
  );

  it('keeps a short label grouped into a single color', () => {
    const result = generateAnimTABFrames(
      { ...rgbDefaults, text: 'Hi', colorLength: 3 },
      animTABDefaults
    );
    expect(result.OutputArray[0]).toContain('Hi');
    expect(result.frames).toEqual([['54DAF4']]);
  });

  it.each([
    [1, 0],
    [1, Number.POSITIVE_INFINITY],
    [1, Number.MAX_SAFE_INTEGER],
    [0, 1],
    [NaN, 1],
  ])(
    'skips invalid dimensions (color length %d, animation length %d)',
    (colorLength, length) => {
      // Stop on the first iteration if a regression would otherwise run indefinitely.
      const next = vi
        .spyOn(ColorAnimatedGradient.prototype, 'next')
        .mockImplementation(() => {
          throw new Error('Unexpected gradient step');
        });
      const result = generateAnimTABFrames(
        { ...rgbDefaults, colorLength },
        { ...animTABDefaults, length }
      );
      expect(result).toEqual({ OutputArray: [], frames: [] });
      expect(next).not.toHaveBeenCalled();
    }
  );

  it('keeps empty text empty', () => {
    expect(
      generateAnimTABFrames({ ...rgbDefaults, text: '' }, animTABDefaults)
    ).toEqual({ OutputArray: [], frames: [] });
  });

  it.each([
    [1, 6],
    [2, 6],
    [3, 8],
    [4, 6],
  ])(
    'keeps the frame count for a normal animation in style %i',
    (type, count) => {
      const result = generateAnimTABFrames(
        { ...rgbDefaults, text: 'Test' },
        { ...animTABDefaults, type }
      );
      expect(result.OutputArray).toHaveLength(count);
      expect(result.frames).toHaveLength(count);
    }
  );
});
