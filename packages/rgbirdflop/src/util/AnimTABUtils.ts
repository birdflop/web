import { ColorAnimatedGradient } from './ColorUtils/index.js';
import { rgbToHex } from './Colors/index.js';
import {
  applyMiniMessageFormatting,
  buildFormatCodes,
  formatNewlines,
  getFormattingAtOffset,
  getRGBColorStop,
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
  Formatting,
} from './Defaults.js';

type SolidFrame = {
  type: 'solid';
  text: string;
  colors: string[];
};

type SegmentsFrame = {
  type: 'segments';
  segments: string[];
  colors: (string | null)[];
};

type TextFrame = SolidFrame | SegmentsFrame;

export function generateAnimTABFrames(
  rgbOptions: typeof rgbDefaults,
  animtabStore: typeof animTABDefaults
) {
  if (rgbOptions.colors.length < 2) return { OutputArray: [], frames: [] };

  const colors = rgbOptions.colors.map(getRGBColorStop);
  const text = rgbOptions.text ?? 'Birdflop';

  const length = (text.length * animtabStore.length) / rgbOptions.colorLength;
  const animType = Number(animtabStore.type);
  const bouncing = animType === ANIMATION_STYLES.BOUNCING;
  const frameCount = Math.max(1, Math.ceil(bouncing ? length : length * 2 - 2));
  // Both the preview and the export must fit in JavaScript arrays, including
  // the return trip of a bouncing animation.
  const outputCount = bouncing && frameCount > 1 ? frameCount * 2 : frameCount;
  if (!Number.isFinite(length) || length <= 0 || outputCount > 0xffffffff)
    return { OutputArray: [], frames: [] };

  const gradient = new ColorAnimatedGradient(
    colors,
    length,
    0,
    rgbOptions.gradientType
  );
  const colorFrames: (string | null)[][] = [];
  const textFrames: TextFrame[] = [];

  if (animType === ANIMATION_STYLES.FULL_TEXT_CYCLE) {
    for (let n = 0; n < frameCount; n++) {
      let hex = rgbToHex(gradient.next());
      if (rgbOptions.lowercase) hex = hex.toLowerCase();
      colorFrames.push([hex]);
      textFrames.push({ type: 'solid', text, colors: [hex] });
    }
  } else {
    const segments = segmentText(text, rgbOptions.colorLength);
    const isTrimmedSpace: boolean[] = [];
    let nonSpaceCount = 0;
    for (let i = 0; i < segments.length; i++) {
      const trimmed = rgbOptions.trimSpaces && /^\s+$/.test(segments[i]);
      isTrimmedSpace.push(trimmed);
      if (!trimmed) nonSpaceCount++;
    }

    const totalSteps = nonSpaceCount > 0 ? frameCount + nonSpaceCount - 1 : 0;
    const stepHexes: string[] = [];
    for (let step = 0; step < totalSteps; step++) {
      let hex = rgbToHex(gradient.next());
      if (rgbOptions.lowercase) hex = hex.toLowerCase();
      stepHexes.push(hex);
    }

    for (let n = 0; n < frameCount; n++) {
      const segmentColors: (string | null)[] = [];
      let stepOffset = n;
      for (let i = 0; i < segments.length; i++) {
        segmentColors.push(isTrimmedSpace[i] ? null : stepHexes[stepOffset++]);
      }
      colorFrames.push(segmentColors);
      textFrames.push({ type: 'segments', segments, colors: segmentColors });
    }
  }

  const OutputArray = formatFrames(textFrames, rgbOptions, gradient, length);

  let processedOutputArray = OutputArray;
  let processedFrames = colorFrames;

  if (animType === ANIMATION_STYLES.LEFT_TO_RIGHT) {
    processedOutputArray = [...OutputArray].reverse();
    processedFrames = [...colorFrames].reverse();
  } else if (bouncing && frameCount > 1) {
    const OutputArray2 = OutputArray.slice();
    processedOutputArray = [...OutputArray].reverse().concat(OutputArray2);
    const colorFrames2 = colorFrames.slice();
    processedFrames = [...colorFrames].reverse().concat(colorFrames2);
  }

  return { OutputArray: processedOutputArray, frames: processedFrames };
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

function formatFrames(
  textFrames: TextFrame[],
  rgbOptions: typeof rgbDefaults,
  gradient: ColorAnimatedGradient,
  length: number
) {
  const OutputArray: string[] = [];
  const text = rgbOptions.text ?? 'Birdflop';
  const firstFrame = textFrames[0];

  if (!firstFrame) return OutputArray;

  if (rgbOptions.colorFormat.color === 'MiniMessage') {
    if (firstFrame.type === 'solid') {
      const formatting = getFormattingAtOffset(0, rgbOptions);
      const formattedText = applyMiniMessageFormatting(
        text,
        formatting,
        rgbOptions
      );
      for (let n = 0; n < textFrames.length; n++) {
        const hex = textFrames[n].colors[0];
        const output = `<color:#${hex}>${formattedText}</color>`;
        OutputArray.push(applyWrappers(output, rgbOptions));
      }
      return OutputArray;
    }

    const sampleHex = createGradientHexSampler(gradient);
    const hasCustomPositions = rgbOptions.colors.some(
      (color, i) => color.pos != (100 / (rgbOptions.colors.length - 1)) * i
    );

    if (hasCustomPositions) {
      const customPlan = prepareMiniMessageCustomPlan(text, rgbOptions);
      for (let n = 0; n < textFrames.length; n++) {
        const output = formatMiniMessageCustomPositions(
          customPlan,
          sampleHex,
          length,
          n
        );
        OutputArray.push(applyWrappers(output, rgbOptions));
      }
      return OutputArray;
    }

    const colorCount = rgbOptions.colors.length;
    const stepStride = length / colorCount;
    const formatting = getFormattingAtOffset(0, rgbOptions);
    const formattedText = applyMiniMessageFormatting(
      text,
      formatting,
      rgbOptions
    );

    for (let n = 0; n < textFrames.length; n++) {
      const animatedColors: string[] = [];
      for (let i = 0; i < colorCount; i++) {
        const offset = (n + i * stepStride) % length;
        animatedColors.push('#' + sampleHex(offset));
      }
      if (animatedColors.length < 2) {
        animatedColors.push('#' + animatedColors[0]);
      }
      const output = `<gradient:${animatedColors.join(':')}>${formattedText}</gradient>`;
      OutputArray.push(applyWrappers(output, rgbOptions));
    }
    return OutputArray;
  }

  if (firstFrame.type === 'solid') {
    const formatting = getFormattingAtOffset(0, rgbOptions);
    for (let n = 0; n < textFrames.length; n++) {
      const hex = textFrames[n].colors[0] ?? '';
      const output = renderTemplateSegment(hex, text, formatting, rgbOptions);
      OutputArray.push(applyWrappers(output, rgbOptions));
    }
    return OutputArray;
  }

  const segments = firstFrame.segments;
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

  for (let n = 0; n < textFrames.length; n++) {
    const frameColors = textFrames[n].colors;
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

    OutputArray.push(applyWrappers(output, rgbOptions));
  }

  return OutputArray;
}

type MiniMessageCustomSlice = {
  currentIndex: number;
  nextIndex: number;
  innerText: string;
};

type MiniMessageCustomPlan = {
  stopCount: number;
  slices: MiniMessageCustomSlice[];
};

function prepareMiniMessageCustomPlan(
  text: string,
  rgbOptions: typeof rgbDefaults
): MiniMessageCustomPlan {
  const colors = sortColors(rgbOptions.colors);

  if (colors[0].pos !== 0) colors.unshift({ hex: colors[0].hex, pos: 0 });
  if (colors[colors.length - 1].pos !== 100)
    colors.push({ hex: colors[colors.length - 1].hex, pos: 100 });

  const slices: MiniMessageCustomSlice[] = [];
  const numSteps = text.length;

  for (let i = 0; i < colors.length - 1; i++) {
    let currentIndex = i;
    let nextIndex = i + 1;

    if (colors[currentIndex].pos > colors[nextIndex].pos) {
      currentIndex = i + 1;
      nextIndex = i;
    }

    const lowerRange = Math.round((colors[currentIndex].pos / 100) * numSteps);
    const upperRange = Math.round((colors[nextIndex].pos / 100) * numSteps);

    if (lowerRange === upperRange) continue;

    const formatting = getFormattingAtOffset(lowerRange, rgbOptions);
    const innerText = applyMiniMessageFormatting(
      text.substring(lowerRange, upperRange),
      formatting,
      rgbOptions
    );
    slices.push({ currentIndex, nextIndex, innerText });
  }

  return { stopCount: colors.length, slices };
}

function formatMiniMessageCustomPositions(
  plan: MiniMessageCustomPlan,
  sampleHex: (offset: number) => string,
  length: number,
  frameIndex: number
) {
  const { stopCount, slices } = plan;
  const stepStride = length / stopCount;
  const animatedHexes: string[] = [];

  for (let i = 0; i < stopCount; i++) {
    const offset = (frameIndex + i * stepStride) % length;
    animatedHexes.push(sampleHex(offset));
  }

  let output = '';
  for (let i = 0; i < slices.length; i++) {
    const { currentIndex, nextIndex, innerText } = slices[i];
    output += `<gradient:#${animatedHexes[currentIndex]}:#${animatedHexes[nextIndex]}>${innerText}</gradient>`;
  }

  return output;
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
