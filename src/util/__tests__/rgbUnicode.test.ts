import { describe, expect, it } from 'vite-plus/test';
import {
  animTABDefaults,
  colorFormats,
  generateAnimTABFrames,
  generateOutput,
  rgbColorDefaultsWithColorMode,
  rgbDefaults,
  segmentText,
} from '@birdflop/rgbirdflop';
import { generateAdvancedOutput } from '../../components/rgbirdflop/advanced/output';
import {
  applyStyleToRange,
  applyTextDiff,
} from '../../components/rgbirdflop/advanced/rgbSegments';
import {
  caretOffsetAtPoint,
  isLineBreak,
  maxColorLength,
  previewCharacters,
} from '../../components/rgbirdflop/previewText';

const red = { hex: '#FF0000', pos: 0 };
const blue = { hex: '#0000FF', pos: 100 };
const uneven = [red, { hex: '#00FF00', pos: 45 }, blue];

describe.each(['🌈', '👩🏽‍💻', 'e\u0301', '🇨🇦', '❤️'])(
  'a gradient containing %s',
  (glyph) => {
    const text = 'A' + glyph + 'B';
    const options = { ...rgbDefaults, text, colors: [red, blue] };
    const mini = { ...options, colorFormat: colorFormats[0], colors: uneven };

    it('uses one color per visible character and reaches both endpoints', () => {
      expect(segmentText(text)).toEqual(['A', glyph, 'B']);
      expect(generateOutput(options)).toBe(
        `&#FF0000A&#800080${glyph}&#0000FFB`
      );
      expect(
        generateAdvancedOutput([{ ...options, colorMode: 'gradient' }], options)
      ).toBe(generateOutput(options));
    });

    it('keeps native text offsets for selective formatting and JSON shadows', () => {
      const result = generateOutput({
        ...options,
        colorFormat: colorFormats[2],
        shadowColors: [
          { ...red, pos: 100 },
          { ...blue, pos: 0 },
        ],
        formatting: [{ start: text.length - 1, end: text.length, bold: true }],
      });
      expect(JSON.parse(result)).toMatchObject({
        extra: [
          { text: 'A', color: red.hex, shadow_color: [0, 0, 1, 1] },
          { text: glyph, color: '#800080' },
          {
            text: 'B',
            color: blue.hex,
            bold: true,
            shadow_color: [1, 0, 0, 1],
          },
        ],
      });
    });

    it('cuts uneven MiniMessage gradients only between visible characters', () => {
      const expected =
        '<gradient:#FF0000:#00FF00>A</gradient>' +
        `<gradient:#00FF00:#0000FF>${glyph}B</gradient>`;
      expect(generateOutput(mini)).toBe(expected);
      expect(
        generateAdvancedOutput([{ ...mini, colorMode: 'gradient' }], mini)
      ).toBe(expected);
    });

    it('uses the same animation frames as three ASCII characters', () => {
      const animation = generateAnimTABFrames(mini, animTABDefaults);
      const reference = generateAnimTABFrames(
        { ...mini, text: 'AXB' },
        animTABDefaults
      );
      expect(animation.frames).toEqual(reference.frames);
      expect(animation.OutputArray).toEqual(
        reference.OutputArray.map((frame) => frame.replace('X', glyph))
      );
    });
  }
);

it('counts a partial final group as a complete color step', () => {
  const options = {
    ...rgbDefaults,
    text: 'ABCDE',
    colors: [red, blue],
    colorLength: 2,
  };
  expect(generateOutput(options)).toBe('&#FF0000AB&#800080CD&#0000FFE');
  expect(segmentText('A🌈B', 2)).toEqual(['A🌈', 'B']);
  expect(segmentText('A\r\nB')).toEqual(['A', '\r\n', 'B']);
});

describe('preview and editor offsets', () => {
  it('restarts color groups but keeps offsets after an earlier segment', () => {
    const text = 'A👩🏽‍💻\nB';
    expect(previewCharacters(text, 2, 4)).toEqual({
      bucketCount: 2,
      characters: [
        { char: 'A', start: 4, end: 5, bucket: 0 },
        { char: '👩🏽‍💻', start: 5, end: 12, bucket: 0 },
        { char: '\n', start: 12, end: 13, bucket: 1 },
        { char: 'B', start: 13, end: 14, bucket: 1 },
      ],
    });
    expect(maxColorLength(text, 2)).toBe(2);
    expect(maxColorLength('', 0)).toBe(1);
  });

  it('places the caret on either side of a whole glyph, including at the last line', () => {
    const { characters } = previewCharacters('A🌈\n👩🏽‍💻');
    const targets = characters.map(({ char, start, end }, i) => {
      const top = i === 3 ? 20 : 0;
      const left = i === 3 ? 0 : i * 10;
      return {
        start,
        end,
        newline: isLineBreak(char),
        rect: { top, left, bottom: top + 16, right: left + 10 },
      };
    });
    expect(caretOffsetAtPoint(targets, 11, 6)).toBe(1);
    expect(caretOffsetAtPoint(targets, 19, 6)).toBe(3);
    expect(caretOffsetAtPoint(targets, 80, 6)).toBe(3);
    expect(caretOffsetAtPoint(targets, 1, 28)).toBe(4);
    expect(caretOffsetAtPoint(targets, 8, 28)).toBe(11);
    expect(caretOffsetAtPoint(targets, 0, 80)).toBe(11);
    expect(caretOffsetAtPoint(targets, 20, -40)).toBe(0);
    expect(caretOffsetAtPoint([], 0, 0)).toBe(0);
  });

  it('keeps an emoji joined across a previous style boundary', () => {
    const segments = [
      { ...rgbColorDefaultsWithColorMode, text: 'A👩', colors: [red] },
      { ...rgbColorDefaultsWithColorMode, text: '💻B', colors: [blue] },
    ];
    const edited = applyTextDiff(segments, 'A👩‍💻B');
    expect(edited.map((seg) => [seg.text, seg.colors])).toEqual([
      ['A👩‍💻', [red]],
      ['B', [blue]],
    ]);
    expect(segments.map((seg) => seg.text)).toEqual(['A👩', '💻B']);
  });

  it('expands a partial selection to the entire grapheme being styled', () => {
    const segments = [{ ...rgbColorDefaultsWithColorMode, text: 'A🌈B' }];
    const edited = applyStyleToRange(segments, 2, 3, (style) => {
      style.colorMode = 'none';
    });
    expect(edited.map((seg) => [seg.text, seg.colorMode])).toEqual([
      ['A', 'gradient'],
      ['🌈', 'none'],
      ['B', 'gradient'],
    ]);
  });
});

describe('animated color groups', () => {
  it('draws a single visible glyph even with an oversized group', () => {
    const options = {
      ...rgbDefaults,
      text: '👩‍💻',
      colorLength: 10,
      colors: [red, blue],
    };
    expect(generateAnimTABFrames(options, animTABDefaults)).toEqual({
      frames: [['FF0000']],
      OutputArray: ['&#FF0000👩‍💻'],
    });
  });

  it('uses the same group size for output, preview and frame counts', () => {
    for (const size of [0, -1, 1.5, Infinity, NaN, 2.9, 3]) {
      const options = {
        ...rgbDefaults,
        text: 'A🌈Be\u0301C',
        colorLength: size,
      };
      const groups = segmentText(options.text, size);
      const { frames } = generateAnimTABFrames(options, animTABDefaults);
      expect(previewCharacters(options.text, size).bucketCount).toBe(
        groups.length
      );
      expect(frames.length).toBe(groups.length * 2 - 2);
      expect(frames[0].length).toBe(groups.length);
    }
    expect(
      generateAnimTABFrames(rgbDefaults, {
        ...animTABDefaults,
        length: Infinity,
      }).frames
    ).toEqual([]);
  });

  it('preserves formatting after an emoji throughout a custom gradient animation', () => {
    const text = 'A🌈B';
    const options = {
      ...rgbDefaults,
      text,
      colors: uneven,
      colorFormat: colorFormats[0],
      formatting: [{ start: 3, end: 4, bold: true }],
    };
    const { OutputArray } = generateAnimTABFrames(options, animTABDefaults);
    expect(OutputArray.length).toBe(4);
    for (const frame of OutputArray) expect(frame).toContain('🌈<b>B</b>');
  });
});
