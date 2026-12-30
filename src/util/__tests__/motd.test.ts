import { describe, expect, it } from 'vite-plus/test';
import {
  centerMotdLine,
  generateMotdOutput,
  MC_COLORS,
  measureMotdLineWidth,
  motdLineToMiniMessage,
  normalizeMotdText,
  parseMotdLine,
  shadowColor,
} from '../motd';
import {
  MC_COLORS as PALETTE,
  normalizeHexColor,
} from '@birdflop/mc-status/motd';

const text = (line: string) =>
  parseMotdLine(line)
    .map((r) => r.text)
    .join('');

describe('MOTD designer parsing (src/util/motd)', () => {
  it('accepts the named palette and its short aliases only', () => {
    for (const { name, hex } of PALETTE) {
      expect(normalizeHexColor(name)).toBe(hex);
      expect(normalizeHexColor(name.replace('_', '').toUpperCase())).toBe(hex);
    }
    expect(normalizeHexColor('reset')).toBe('#FFFFFF');
    expect(normalizeHexColor('constructor')).toBeNull();
  });

  it('applies legacy colors after a hex color', () => {
    const runs = parseMotdLine('&#FF54A1Pink &aGreen');
    expect(runs.map((r) => r.style.color)).toEqual(['#FF54A1', '#55FF55']);
  });

  it('applies legacy colors after a spread hex color', () => {
    const runs = parseMotdLine('&x&1&2&3&4&5&6Hex &cRed');
    expect(runs.map((r) => r.style.color)).toEqual(['#123456', '#FF5555']);
  });

  it('resets formatting on a color code (Minecraft rule)', () => {
    const runs = parseMotdLine('&6&lEpic &7| &eSurvival');
    expect(runs[0].style).toMatchObject({ color: '#FFAA00', bold: true });
    expect(runs[1].style).toMatchObject({ color: '#AAAAAA', bold: false });
    expect(runs[2].style).toMatchObject({ color: '#FFFF55', bold: false });
  });

  it('&r resets color and formatting, and later legacy codes still apply', () => {
    const runs = parseMotdLine('&#123456&lA&rB&cC');
    expect(runs[0].style).toMatchObject({ color: '#123456', bold: true });
    expect(runs[1].style).toMatchObject({ color: '#FFFFFF', bold: false });
    expect(runs[2].style.color).toBe('#FF5555');
  });

  it('keeps user text that looks like markup', () => {
    expect(text('&6<<< Welcome >>>')).toBe('<<< Welcome >>>');
    expect(text('<3 you & <name>')).toBe('<3 you & <name>');
  });

  it('keeps a lone & and incomplete codes as text', () => {
    expect(text('Tom & Jerry &')).toBe('Tom & Jerry &');
    // An incomplete spread hex keeps "&x"; the trailing &f codes still apply.
    expect(text('&x&f&f')).toBe('&x');
  });

  it('renders MOTD raw from a status ping with bold/italic intact', () => {
    // motdRunsToRaw shape: color first, then formats.
    const runs = parseMotdLine('§#FF54A1§lBold §#55FFFF§oItalic');
    expect(runs[0].style).toMatchObject({ color: '#FF54A1', bold: true });
    expect(runs[1].style).toMatchObject({
      color: '#55FFFF',
      italic: true,
      bold: false,
    });
  });

  it('decodes entities only for real HTML input', () => {
    expect(
      normalizeMotdText('<span style="color: #FF5555">a &amp; b</span>')
    ).toBe('§#FF5555a & b§r');
    expect(normalizeMotdText('a &amp; b')).toBe('a &amp; b');
  });

  it('round-trips designer output to section format', () => {
    expect(generateMotdOutput('&#FF54A1Hi', '', 'section')).toBe(
      '§x§F§F§5§4§A§1Hi'
    );
  });

  it('converts legacy, hex, and formatting codes to MiniMessage output', () => {
    expect(motdLineToMiniMessage('&6&lEpic &7| &#FF54A1&oSurvival')).toBe(
      '<gold><bold>Epic </bold></gold><gray>| </gray><color:#FF54A1><italic>Survival</italic></color>'
    );
    expect(motdLineToMiniMessage('&fPlain <text>')).toBe('Plain \\<text>');
    expect(generateMotdOutput('&aLine 1', '&bLine 2', 'minimessage')).toBe(
      '<green>Line 1</green>\n<aqua>Line 2</aqua>'
    );
  });

  it('measures Minecraft glyph widths and centers lines idempotently', () => {
    // 'i' = 2px, 'a' = 6px, bold adds +1px per character
    expect(measureMotdLineWidth('ia')).toBe(8);
    expect(measureMotdLineWidth('&lia')).toBe(10);

    const centered = centerMotdLine('&6&lBirdflop');
    expect(centered.startsWith(' ')).toBe(true);
    expect(centered.trimStart()).toBe('&6&lBirdflop');
    // Re-centering an already-centered line is idempotent
    expect(centerMotdLine(centered)).toBe(centered);
    // Lines already wider than 270px are not padded
    const wide = 'W'.repeat(50);
    expect(centerMotdLine(wide)).toBe(wide);
    expect(centerMotdLine('   ')).toBe('');
  });

  it('derives formatted display names and shared shadow colors from mc-status', () => {
    expect(MC_COLORS).toHaveLength(16);
    expect(MC_COLORS[1]).toEqual({
      code: '1',
      name: 'Dark Blue',
      hex: '#0000AA',
    });
    expect(MC_COLORS[13]).toEqual({
      code: 'd',
      name: 'Light Purple',
      hex: '#FF55FF',
    });
    expect(shadowColor('#FF54A1')).toBe('#401528');
  });
});
