import colors from './colors';
import patterns from './patterns';

export type BannerColor = keyof typeof colors;
export type BannerPattern = (typeof patterns)[number];
export type BannerCommandTarget = 'banner' | 'shield';

export interface BannerPatternLayer {
  color: BannerColor;
  pattern: BannerPattern;
}

/**
 * Generates a Minecraft 1.20.5+ `/give` command for either a Banner or a Shield
 * carrying the selected base color and pattern layers.
 */
export function generateBannerCommand(
  baseColor: BannerColor,
  layers: readonly BannerPatternLayer[],
  target: BannerCommandTarget = 'banner'
): string {
  const serializedLayers = layers
    .map((layer) => `{pattern:${layer.pattern},color:${layer.color}}`)
    .join(',');

  if (target === 'shield') {
    return `/give @p minecraft:shield[base_color=${baseColor},banner_patterns=[${serializedLayers}]]`;
  }

  return `/give @p minecraft:${baseColor}_banner[banner_patterns=[${serializedLayers}]]`;
}

/** Generates a random banner base color and pattern stack for quick inspiration. */
export function generateRandomBanner(
  layerCount?: number,
  random: () => number = Math.random
): { color: BannerColor; patterns: BannerPatternLayer[] } {
  const colorKeys = Object.keys(colors) as BannerColor[];
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(random() * items.length) % items.length];

  const baseColor = pick(colorKeys);
  const count =
    layerCount !== undefined
      ? Math.max(0, Math.floor(layerCount))
      : 3 + Math.floor(random() * 3);

  const generatedLayers: BannerPatternLayer[] = [];
  for (let i = 0; i < count; i++) {
    generatedLayers.push({
      color: pick(colorKeys),
      pattern: pick(patterns),
    });
  }

  return { color: baseColor, patterns: generatedLayers };
}
