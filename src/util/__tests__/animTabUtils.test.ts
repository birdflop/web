import { describe, it, expect, vi } from 'vite-plus/test';
import {
  AnimationOutput,
  ANIMATION_STYLES,
  ColorAnimatedGradient,
  ColorGradient,
  GRADIENT_TYPES,
  animTABDefaults,
  colorFormats,
  generateAnimTABFrames,
  getRGBColorStop,
  rgbDefaults,
} from '@birdflop/rgbirdflop';

describe('ColorGradient and ColorAnimatedGradient colorAtStep', () => {
  it('matches sequential next() across all gradient types without mutating step state', () => {
    const baseStops = [
      { hex: '#ff0066', pos: 20 },
      { hex: '#ffffff', pos: 50 },
      { hex: '#00ffee', pos: 85 },
    ];

    for (const gradientType of GRADIENT_TYPES) {
      const staticSeq = new ColorGradient(
        baseStops.map(getRGBColorStop),
        12,
        gradientType
      );
      const staticDirect = new ColorGradient(
        baseStops.map(getRGBColorStop),
        12,
        gradientType
      );

      for (let step = 0; step < 16; step++) {
        expect(staticDirect.colorAtStep(step)).toEqual(staticSeq.next());
      }
      // Calling colorAtStep did not advance next()
      expect(staticDirect.next()).toEqual(staticDirect.colorAtStep(0));

      const animDirect = new ColorAnimatedGradient(
        baseStops.map(getRGBColorStop),
        12,
        0,
        gradientType
      );
      for (const offset of [-3, 0, 1.5, 4.25, 11, 15.75]) {
        const fresh = new ColorAnimatedGradient(
          baseStops.map(getRGBColorStop),
          12,
          offset,
          gradientType
        );
        expect(animDirect.colorAtStep(offset)).toEqual(fresh.next());
      }
    }
  });
});

describe('generateAnimTABFrames and AnimationOutput', () => {
  it('reuses a single gradient sequence instead of re-evaluating per frame', () => {
    const rgb = {
      ...rgbDefaults,
      text: 'Welcome to Birdflop Hosting!',
      colorFormat: colorFormats[1],
      colors: [
        { hex: '#ff0066', pos: 20 },
        { hex: '#ffffff', pos: 50 },
        { hex: '#00ffee', pos: 90 },
      ],
      gradientType: 'oklab' as const,
    };
    const anim = {
      ...animTABDefaults,
      type: ANIMATION_STYLES.LEFT_TO_RIGHT,
      length: 2,
    };

    const nextSpy = vi.spyOn(ColorAnimatedGradient.prototype, 'next');
    const result = generateAnimTABFrames(rgb, anim);
    const callCount = nextSpy.mock.calls.length;
    nextSpy.mockRestore();

    // 28 chars * 2 = 56 -> 110 frames; 25 non-space chars -> 110 + 25 - 1 = 134 steps
    expect(result.frames).toHaveLength(110);
    expect(result.OutputArray).toHaveLength(110);
    expect(callCount).toBe(134);
  });

  it('produces consistent frames across all animation styles, formats, and special characters', () => {
    const customColors = [
      { hex: '#ff0066', pos: 25 },
      { hex: '#ffffff', pos: 50 },
      { hex: '#00ffee', pos: 90 },
    ];

    // Special replacement characters ($& / $$) and lowercase handling
    const specialRgb = {
      ...rgbDefaults,
      text: '$&AB $$ C',
      colorLength: 2,
      colors: customColors,
      colorFormat: colorFormats[1],
      lowercase: true,
      baseFormatting: { bold: true },
      prefixSuffix: '[$t]',
    };
    const { OutputArray, frames } = generateAnimTABFrames(specialRgb, {
      ...animTABDefaults,
      type: ANIMATION_STYLES.RIGHT_TO_LEFT,
      length: 1,
    });
    expect(frames.length).toBeGreaterThan(0);
    expect(OutputArray).toHaveLength(frames.length);
    for (const line of OutputArray) {
      expect(line.startsWith('[')).toBe(true);
      expect(line.endsWith(']')).toBe(true);
      // '$&' in a single segment matches renderTemplateSegment's String.prototype.replace behavior
      expect(line).toContain('$c');
    }

    // MiniMessage uniform & custom stop positions + full-text cycle
    const miniUniform = generateAnimTABFrames(
      {
        ...rgbDefaults,
        text: 'Birdflop',
        colorFormat: colorFormats[0],
        baseFormatting: { bold: true },
      },
      { ...animTABDefaults, type: ANIMATION_STYLES.BOUNCING, length: 1 }
    );
    expect(miniUniform.OutputArray).toHaveLength(16);
    expect(miniUniform.OutputArray[0]).toMatch(
      /^<b><gradient:#[0-9A-F]{6}:#[0-9A-F]{6}>Birdflop<\/gradient><\/b>$/
    );

    const miniCustom = generateAnimTABFrames(
      {
        ...rgbDefaults,
        text: 'Birdflop',
        colors: customColors,
        colorFormat: colorFormats[0],
      },
      { ...animTABDefaults, type: ANIMATION_STYLES.LEFT_TO_RIGHT, length: 1 }
    );
    expect(miniCustom.OutputArray).toHaveLength(14);
    expect(miniCustom.OutputArray[0]).toContain('<gradient:#');

    const fullCycle = AnimationOutput(
      {
        ...rgbDefaults,
        text: 'Hi',
        colorFormat: colorFormats[0],
        lowercase: true,
      },
      { ...animTABDefaults, type: ANIMATION_STYLES.FULL_TEXT_CYCLE, length: 2 }
    );
    expect(fullCycle).toContain('change-interval: 50');
    expect(fullCycle).toContain('<color:#');
  });

  it('returns empty arrays when fewer than two colors are provided', () => {
    const result = generateAnimTABFrames(
      { ...rgbDefaults, colors: [{ hex: '#ffffff', pos: 0 }] },
      animTABDefaults
    );
    expect(result).toEqual({ OutputArray: [], frames: [] });
  });
});
