import { ColorAnimatedGradient } from './ColorUtils/index.js';
import { rgbToHex } from './Colors/index.js';
import {
  applySelectiveFormattingToText,
  buildFormatCodes,
  formatNewlines,
  getFormattingAtOffset,
  getRGBColorStop,
  gradientTextStops,
  isDispersed,
  sortColors,
  applyFont,
  renderTemplateSegment,
  applyWrappers,
  segmentText,
  isFormattingEqual,
} from './RGBUtils.js';
import {
  ANIMATION_STYLES,
  animTABDefaults,
  rgbDefaults,
  ColorStop,
  Formatting,
} from './Defaults.js';

export function generateAnimTABFrames(
  rgbOptions: typeof rgbDefaults,
  animtabStore: typeof animTABDefaults
) {
  if (rgbOptions.colors.length < 2) return { OutputArray: [], frames: [] };

  const text = rgbOptions.text ?? 'Birdflop';
  const segments = segmentText(text, rgbOptions.colorLength);
  const length = segments.length * animtabStore.length;
  const type = Number(animtabStore.type);
  const solid = type === ANIMATION_STYLES.FULL_TEXT_CYCLE;
  const bouncing = type === ANIMATION_STYLES.BOUNCING;
  const frameCount = Math.max(1, Math.ceil(bouncing ? length : length * 2 - 2));
  // Both the preview and the export must fit in JavaScript arrays, including
  // the return trip of a bouncing animation.
  const outputCount = bouncing && frameCount > 1 ? frameCount * 2 : frameCount;
  if (!Number.isFinite(length) || length <= 0 || outputCount > 0xffffffff)
    return { OutputArray: [], frames: [] };

  const stops = sortColors(rgbOptions.colors);
  const gradient = new ColorAnimatedGradient(
    stops.map(getRGBColorStop),
    length,
    0,
    rgbOptions.gradientType
  );

  // Every frame starts one step further along the same run of colors.
  const groups = solid ? [text] : segments;
  const trimmed = groups.map(
    (segment) => !solid && rgbOptions.trimSpaces && !segment.trim()
  );
  const colored = trimmed.filter((isTrimmed) => !isTrimmed).length;
  const steps = colored ? frameCount + colored - 1 : 0;
  const hexes: string[] = [];
  for (let step = 0; step < steps; step++) {
    const hex = rgbToHex(gradient.next());
    hexes.push(rgbOptions.lowercase ? hex.toLowerCase() : hex);
  }
  const frames: (string | null)[][] = [];
  for (let n = 0; n < frameCount; n++) {
    let step = n;
    frames.push(trimmed.map((isTrimmed) => (isTrimmed ? null : hexes[step++])));
  }

  let lines: string[];
  if (rgbOptions.colorFormat.color !== 'MiniMessage') {
    lines = formatTemplateFrames(groups, frames, rgbOptions);
  } else if (solid) {
    const inner = applySelectiveFormattingToText(text, 0, rgbOptions);
    lines = frames.map(([hex]) => `<color:#${hex}>${inner}</color>`);
  } else {
    lines = formatMiniMessageFrames(
      text,
      stops,
      gradient,
      length,
      frameCount,
      rgbOptions
    );
  }
  const OutputArray = lines.map((line) => applyWrappers(line, rgbOptions));

  if (bouncing && frameCount > 1) {
    return {
      OutputArray: [...OutputArray].reverse().concat(OutputArray),
      frames: [...frames].reverse().concat(frames),
    };
  }
  if (type === ANIMATION_STYLES.LEFT_TO_RIGHT) {
    OutputArray.reverse();
    frames.reverse();
  }
  return { OutputArray, frames };
}

function createGradientHexSampler(gradient: ColorAnimatedGradient) {
  const cache = new Map<number, string>();
  return (offset: number): string => {
    const cached = cache.get(offset);
    if (cached !== undefined) return cached;
    const hex = rgbToHex(gradient.colorAtStep(offset));
    if (!Number.isNaN(offset)) {
      cache.set(offset, hex);
    }
    return hex;
  };
}

/** MiniMessage draws the gradient itself, so only the colors at its stops
 * change between frames. Keep the original text and textarea offsets for all
 * formatting, even for multi-code-point emoji. */
function formatMiniMessageFrames(
  text: string,
  stops: ColorStop[],
  gradient: ColorAnimatedGradient,
  length: number,
  frameCount: number,
  rgbOptions: typeof rgbDefaults
) {
  const sampleHex = createGradientHexSampler(gradient);
  // Unevenly spaced colors need a gradient of their own between each pair.
  const ranges = isDispersed(stops) ? [] : gradientTextStops(text, stops);
  const parts = ranges.slice(1).map((stop, i) => {
    const start = ranges[i].offset;
    return applySelectiveFormattingToText(
      text.slice(start, stop.offset),
      start,
      rgbOptions
    );
  });
  const whole = ranges.length
    ? ''
    : applySelectiveFormattingToText(text, 0, rgbOptions);
  const stopCount = ranges.length || stops.length;
  const stride = length / stopCount;

  const lines: string[] = [];
  for (let n = 0; n < frameCount; n++) {
    const hexes: string[] = [];
    for (let i = 0; i < stopCount; i++)
      hexes.push('#' + sampleHex((n + i * stride) % length));

    if (!ranges.length) {
      lines.push(`<gradient:${hexes.join(':')}>${whole}</gradient>`);
      continue;
    }
    let line = '';
    for (let i = 0; i < parts.length; i++) {
      if (parts[i])
        line += `<gradient:${hexes[i]}:${hexes[i + 1]}>${parts[i]}</gradient>`;
    }
    lines.push(line);
  }
  return lines;
}

function formatTemplateFrames(
  segments: string[],
  frames: (string | null)[][],
  rgbOptions: typeof rgbDefaults
) {
  // Everything but the color is the same in each frame, so prepare it once.
  const segmentFormattings: Formatting[] = [];
  const sameFormattingAsPrev: boolean[] = [];
  const nullSegmentTexts: string[] = [];
  const formattedSegmentTexts: string[] = [];
  const segmentHasDollar: boolean[] = [];
  const segmentFormatCodes: string[] = [];
  const skipSegmentOutputs: (string | null)[] = [];
  const baseTemplate = rgbOptions.colorFormat.color;
  const canPrecomputeSkip = baseTemplate.includes('$c');
  const hasSelectiveFormatting = Boolean(
    rgbOptions.formatting && rgbOptions.formatting.length > 0
  );
  const canUseFastTemplate =
    !hasSelectiveFormatting &&
    canPrecomputeSkip &&
    !baseTemplate.includes('$C') &&
    !baseTemplate.includes('$F');

  let charIndex = 0;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const formatting = getFormattingAtOffset(charIndex, rgbOptions);
    segmentFormattings.push(formatting);
    sameFormattingAsPrev.push(
      i > 0 && isFormattingEqual(formatting, segmentFormattings[i - 1])
    );
    nullSegmentTexts.push(
      formatting.font ? applyFont(segment, formatting.font) : segment
    );
    let segText = formatNewlines(segment, rgbOptions.colorFormat.newline);
    if (formatting.font) {
      segText = applyFont(segText, formatting.font);
    }
    formattedSegmentTexts.push(segText);
    segmentHasDollar.push(segText.includes('$'));
    segmentFormatCodes.push(buildFormatCodes(formatting, rgbOptions));
    skipSegmentOutputs.push(
      canPrecomputeSkip
        ? renderTemplateSegment('', segment, formatting, rgbOptions, true)
        : null
    );
    charIndex += segment.length;
  }

  const hexTemplateCache = canUseFastTemplate
    ? new Map<string, [string, string]>()
    : null;
  const getHexTemplateParts = (
    hex: string,
    formatCodes: string
  ): [string, string] => {
    const key = formatCodes ? `${hex}\0${formatCodes}` : hex;
    const cached = hexTemplateCache!.get(key);
    if (cached) return cached;
    let out = baseTemplate;
    for (let k = 1; k <= 6; k++) {
      out = out.replace(`$${k}`, hex.charAt(k - 1));
    }
    out = out.replace('$f', formatCodes);
    if (rgbOptions.lowercase) out = out.toLowerCase();
    const cIndex = out.indexOf('$c');
    const parts: [string, string] = [
      out.slice(0, cIndex),
      out.slice(cIndex + 2),
    ];
    hexTemplateCache!.set(key, parts);
    return parts;
  };

  const lines: string[] = [];
  for (const frameColors of frames) {
    let output = '';
    let previousHex: string | null = null;

    for (let i = 0; i < segments.length; i++) {
      const hex = frameColors[i];

      if (hex === null) {
        output += nullSegmentTexts[i];
        previousHex = null;
        continue;
      }

      const skipColor =
        previousHex !== null && hex === previousHex && sameFormattingAsPrev[i];

      if (skipColor && skipSegmentOutputs[i] !== null) {
        output += skipSegmentOutputs[i];
      } else if (canUseFastTemplate && !segmentHasDollar[i]) {
        const [prefix, suffix] = getHexTemplateParts(
          hex,
          segmentFormatCodes[i]
        );
        output += prefix + formattedSegmentTexts[i] + suffix;
      } else {
        output += renderTemplateSegment(
          hex,
          segments[i],
          segmentFormattings[i],
          rgbOptions,
          skipColor
        );
      }
      previousHex = hex;
    }

    lines.push(output);
  }

  return lines;
}

export function AnimationOutput(
  rgbOptions: typeof rgbDefaults,
  animtabStore: typeof animTABDefaults
) {
  let FinalOutput;

  const AnimFrames = generateAnimTABFrames(rgbOptions, animtabStore);
  let { OutputArray } = AnimFrames;

  const format = animtabStore.outputFormat;
  FinalOutput = format.replace('%name%', animtabStore.name);
  FinalOutput = FinalOutput.replace('%speed%', `${animtabStore.speed}`);

  const outputFormat = FinalOutput.match(/%output:{(.*\$t.*)}%/);
  if (outputFormat)
    OutputArray = OutputArray.map((output) =>
      outputFormat[1].replace('$t', output)
    );
  FinalOutput = FinalOutput.replace(
    /%output:{.*\$t.*}%/,
    OutputArray.join('\n')
  );
  return FinalOutput;
}
