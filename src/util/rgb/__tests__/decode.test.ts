import { describe, expect, it } from 'vite-plus/test';
import {
  buildFormatSegments,
  decodeLegacy,
  getSignificantPoints,
} from '../Decode';
import { decodeMiniMessage } from '../MiniMessageDecode';

describe('decodeMiniMessage', () => {
  it('returns null when no MiniMessage color or formatting tags are present', () => {
    expect(decodeMiniMessage('Plain text without tags')).toBeNull();
    expect(decodeMiniMessage('<unknown>text')).toBeNull();
  });

  it('decodes named colors with and without underscores, shorthand hex, and formatting', () => {
    const res = decodeMiniMessage(
      '<dark_blue><bold>Hi</bold></dark_blue><#0f8><i>Ok</i>'
    );
    expect(res).not.toBeNull();
    expect(res!.plainText).toBe('HiOk');
    expect(res!.charColors.map((c) => c.hex)).toEqual([
      '#0000aa',
      '#0000aa',
      '#00ff88',
      '#00ff88',
    ]);
    expect(res!.charFormattings).toEqual([
      { bold: true },
      { bold: true },
      { italic: true },
      { italic: true },
    ]);
  });

  it('interpolates multi-span gradients continuously across nested formatting tags', () => {
    const res = decodeMiniMessage(
      '<gradient:#000000:#ffffff>A<b>B</b>C</gradient>'
    );
    expect(res).not.toBeNull();
    expect(res!.plainText).toBe('ABC');
    expect(res!.charColors.map((c) => c.hex)).toEqual([
      '#000000',
      '#808080',
      '#ffffff',
    ]);
    expect(res!.charColors.map((c) => c.pos)).toEqual([0, 50, 100]);
    expect(buildFormatSegments(res!.charFormattings)).toEqual([
      { start: 1, end: 2, bold: true },
    ]);
  });

  it('preserves escaped angle brackets and supports closing tags', () => {
    const res = decodeMiniMessage('<red>\\<hi\\></red>!');
    expect(res).not.toBeNull();
    expect(res!.plainText).toBe('<hi>!');
    expect(res!.charColors[0].hex).toBe('#ff5555');
    expect(res!.charColors[4].hex).toBe('#ffffff');
  });
});

describe('decodeLegacy and getSignificantPoints', () => {
  it('decodes hex codes, formatting codes, and resets', () => {
    const res = decodeLegacy('&#ff0000&lHi&r&#0000ffBye');
    expect(res).not.toBeNull();
    expect(res!.plainText).toBe('HiBye');
    expect(res!.colors.map((c) => c.hex)).toEqual([
      '#ff0000',
      '#ff0000',
      '#0000ff',
      '#0000ff',
      '#0000ff',
    ]);
    expect(buildFormatSegments(res!.charFormattings)).toEqual([
      { start: 0, end: 2, bold: true },
    ]);
  });

  it('extracts significant color stops from decoded gradients', () => {
    const pts = getSignificantPoints(
      ['#ff0000', '#ff1100', '#00ff00', '#0000ff'],
      50
    );
    expect(pts[0]).toBe('#ff0000');
    expect(pts[pts.length - 1]).toBe('#0000ff');
    expect(pts).toContain('#00ff00');
  });
});
