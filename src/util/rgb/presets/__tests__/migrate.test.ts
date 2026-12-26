import { describe, expect, it } from 'vite-plus/test';
import {
  colorFormats,
  combinedDefaults,
  generateOutput,
} from '@birdflop/rgbirdflop';
import { loadPreset } from '..';

const colors = ['#ff0000', '#00ff00', '#0000ff'];
const stops = [
  { hex: colors[0], pos: 0 },
  { hex: colors[1], pos: 50 },
  { hex: colors[2], pos: 100 },
];

describe('legacy RGB presets', () => {
  it('upgrades a v2 prefix, format and colors through every version', () => {
    const preset = loadPreset(
      JSON.stringify({
        version: 2,
        text: 'ABC',
        prefix: '/say ',
        format: 'MiniMessage',
        bold: true,
        colors,
      })
    );
    expect(preset).toEqual({
      version: combinedDefaults.version,
      text: 'ABC',
      prefixSuffix: '/say $t',
      colorFormat: colorFormats[0],
      baseFormatting: { bold: true },
      colors: stops,
    });
    expect(generateOutput({ ...combinedDefaults, ...preset })).toBe(
      '/say <b><gradient:#ff0000:#00ff00:#0000ff>ABC</gradient></b>'
    );
    expect(loadPreset(JSON.stringify(preset))).toEqual(preset);
  });

  it('keeps a custom v2 format and avoids inventing one when omitted', () => {
    const custom = loadPreset(
      JSON.stringify({ version: 2, format: '$f$c', formatchar: '!' })
    );
    expect(custom.colorFormat).toEqual({ color: '$f$c', char: '!' });
    expect(loadPreset(JSON.stringify({ version: 2, colors }))).toEqual({
      version: combinedDefaults.version,
      colors: stops,
    });
  });

  it('converts v3 strings just once and preserves animation settings', () => {
    const preset = loadPreset(
      JSON.stringify({
        version: 3,
        colors,
        name: 'scoreboard',
        speed: 125,
        bold: false,
        italic: true,
        strikethrough: true,
        obfuscate: true,
        underline: true,
        prefixsuffix: '[$t]',
      })
    );
    expect(preset).toEqual({
      version: combinedDefaults.version,
      colors: stops,
      name: 'scoreboard',
      speed: 125,
      baseFormatting: {
        italic: true,
        underline: true,
        strikethrough: true,
        obfuscate: true,
      },
      prefixSuffix: '[$t]',
    });
  });

  it('keeps disabled space trimming, shadow stops and v4 color length', () => {
    const positioned = [
      { hex: '#123456', pos: 15 },
      { hex: '#ffffff', pos: 90 },
    ];
    const preset = loadPreset(
      JSON.stringify({
        version: 4,
        trimspaces: false,
        colorlength: 3,
        shadowcolors: stops,
        colors: positioned,
      })
    );
    expect(preset).toEqual({
      version: combinedDefaults.version,
      colors: positioned,
      shadowColors: stops,
      colorLength: 3,
      trimSpaces: false,
    });
  });

  it('keeps a finite position for a single color, including unversioned imports', () => {
    for (const version of [undefined, 3, combinedDefaults.version]) {
      const preset = loadPreset(
        JSON.stringify({ version, colors: ['#ABCDEF'] })
      );
      expect(preset.colors).toEqual([{ hex: '#ABCDEF', pos: 0 }]);
    }
  });

  it('rejects non-object JSON before migration', () => {
    for (const input of ['null', '[]', '"preset"', '1']) {
      expect(() => loadPreset(input)).toThrow(/preset object/i);
    }
  });

  it('rejects unknown versions before a write back to storage', () => {
    expect(() => loadPreset(JSON.stringify({ version: 99, colors }))).toThrow(
      /version/i
    );
  });
});
