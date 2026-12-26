import { describe, expect, it } from 'vite-plus/test';
import colors from '../colors';
import { generateBannerCommand, generateRandomBanner } from '../commands';
import patterns from '../patterns';

describe('banner commands and randomization', () => {
  it('generates Banner /give commands matching Minecraft 1.20.5+ item components', () => {
    expect(generateBannerCommand('blue', [])).toBe(
      '/give @p minecraft:blue_banner[banner_patterns=[]]'
    );
    expect(
      generateBannerCommand('white', [
        { color: 'red', pattern: 'cross' },
        { color: 'black', pattern: 'border' },
      ])
    ).toBe(
      '/give @p minecraft:white_banner[banner_patterns=[{pattern:cross,color:red},{pattern:border,color:black}]]'
    );
  });

  it('generates Shield /give commands with base_color and banner_patterns', () => {
    expect(
      generateBannerCommand(
        'cyan',
        [{ color: 'yellow', pattern: 'creeper' }],
        'shield'
      )
    ).toBe(
      '/give @p minecraft:shield[base_color=cyan,banner_patterns=[{pattern:creeper,color:yellow}]]'
    );
  });

  it('generates valid random banners with deterministic RNG and requested layer counts', () => {
    let seed = 0;
    const rng = () => {
      seed = (seed + 0.37) % 1;
      return seed;
    };

    const banner = generateRandomBanner(4, rng);
    expect(banner.color in colors).toBe(true);
    expect(banner.patterns).toHaveLength(4);
    for (const layer of banner.patterns) {
      expect(layer.color in colors).toBe(true);
      expect(patterns).toContain(layer.pattern);
    }

    const defaultBanner = generateRandomBanner(undefined, rng);
    expect(defaultBanner.patterns.length).toBeGreaterThanOrEqual(3);
    expect(defaultBanner.patterns.length).toBeLessThanOrEqual(5);
  });
});
