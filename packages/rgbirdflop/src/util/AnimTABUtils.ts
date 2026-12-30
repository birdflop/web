import { ColorAnimatedGradient } from './ColorUtils';
import { rgbToHex } from './Colors';
import {
  applySelectiveFormattingToText,
  gradientTextStops,
  isDispersed,
  getFormattingAtOffset,
  getRGBColorStop,
  sortColors,
  applyFont,
  renderTemplateSegment,
  applyWrappers,
  segmentText,
  isFormattingEqual,
} from './RGBUtils';
import {
  ANIMATION_STYLES,
  animTABDefaults,
  rgbDefaults,
  Formatting,
} from './Defaults';

export function generateAnimTABFrames(
  rgbOptions: typeof rgbDefaults,
  animtabStore: typeof animTABDefaults
) {
  if (rgbOptions.colors.length < 2) return { OutputArray: [], frames: [] };

  const text = rgbOptions.text ?? 'Birdflop';
  const segments = segmentText(text, rgbOptions.colorLength);
  const length = segments.length * animtabStore.length;
  if (!Number.isFinite(length) || length <= 0)
    return { OutputArray: [], frames: [] };

  const type = Number(animtabStore.type);
  const solid = type === ANIMATION_STYLES.FULL_TEXT_CYCLE;
  const bouncing = type === ANIMATION_STYLES.BOUNCING;
  const loopAmount = bouncing ? length : Math.max(1, length * 2 - 2);
  const stops = sortColors(rgbOptions.colors);
  const colors = stops.map(getRGBColorStop);
  const gradientAt = (offset: number) =>
    new ColorAnimatedGradient(colors, length, offset, rgbOptions.gradientType);

  // Only the colors change between frames. Keep the original text and
  // textarea offsets for all formatting, even for multi-code-point emoji.
  const mini = rgbOptions.colorFormat.color === 'MiniMessage';
  const ranges =
    mini && !solid && !isDispersed(stops) ? gradientTextStops(text, stops) : [];
  const formatted =
    mini && !ranges.length
      ? applySelectiveFormattingToText(text, 0, rgbOptions)
      : '';
  const parts = ranges.slice(1).map((stop, i) => {
    const start = ranges[i].offset;
    return applySelectiveFormattingToText(
      text.slice(start, stop.offset),
      start,
      rgbOptions
    );
  });
  const groups = solid ? [text] : segments;
  let offset = 0;
  const formatting = groups.map((segment) => {
    const fmt = getFormattingAtOffset(offset, rgbOptions);
    offset += segment.length;
    return fmt;
  });

  const frames: (string | null)[][] = [];
  const OutputArray: string[] = [];
  for (let n = 0; n < loopAmount; n++) {
    const gradient = gradientAt(n);
    const frame = groups.map((segment) => {
      if (!solid && rgbOptions.trimSpaces && !segment.trim()) return null;
      const hex = rgbToHex(gradient.next());
      return rgbOptions.lowercase ? hex.toLowerCase() : hex;
    });
    frames.push(frame);

    let output: string;
    if (!mini) {
      output = formatTemplateFrame(groups, frame, formatting, rgbOptions);
    } else if (solid) {
      output = `<color:#${frame[0]}>${formatted}</color>`;
    } else {
      const positions = ranges.length ? ranges : stops;
      const animated = positions.map((_, i) => {
        const position = (n + i * (length / positions.length)) % length;
        return '#' + rgbToHex(gradientAt(position).next());
      });
      output = ranges.length
        ? parts
            .map((part, i) =>
              part
                ? `<gradient:${animated[i]}:${animated[i + 1]}>${part}</gradient>`
                : ''
            )
            .join('')
        : `<gradient:${animated.join(':')}>${formatted}</gradient>`;
    }
    OutputArray.push(applyWrappers(output, rgbOptions));
  }

  if (bouncing) {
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

function formatTemplateFrame(
  groups: string[],
  colors: (string | null)[],
  formatting: Formatting[],
  rgbOptions: typeof rgbDefaults
) {
  let output = '';
  for (let i = 0; i < groups.length; i++) {
    const segment = groups[i];
    const hex = colors[i];
    const fmt = formatting[i];
    if (hex === null) {
      output += fmt.font ? applyFont(segment, fmt.font) : segment;
      continue;
    }
    const skipColor =
      colors[i - 1] === hex && isFormattingEqual(fmt, formatting[i - 1]);
    output += renderTemplateSegment(hex, segment, fmt, rgbOptions, skipColor);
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
