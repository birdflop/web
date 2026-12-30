// Utilities for the MOTD Designer resource and MOTD rendering (MotdText).
// Parsing (legacy &/§ codes, hex, spread hex, the MiniMessage subset and our
// own HTML) lives in @birdflop/mc-status so the server-list status pipeline
// and the designer share one implementation; this module adds the designer's
// palette metadata and output encoders.

import {
  MC_COLORS as BASE_MC_COLORS,
  parseMotdLine,
  type MCColor,
} from '@birdflop/mc-status/motd';

export {
  isCustomHexColor,
  normalizeMotdText,
  parseMotdLine,
  shadowColor,
  type MCColor,
  type MotdRun,
  type MotdStyle,
} from '@birdflop/mc-status/motd';

function formatColorName(name: string): string {
  return name
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

// The 16 standard Minecraft legacy colors, in code order, with display names.
export const MC_COLORS: MCColor[] = BASE_MC_COLORS.map((c) => ({
  ...c,
  name: formatColorName(c.name),
}));

export const MC_FORMATS = [
  { code: 'l', name: 'Bold' },
  { code: 'o', name: 'Italic' },
  { code: 'n', name: 'Underline' },
  { code: 'm', name: 'Strikethrough' },
  { code: 'k', name: 'Obfuscated' },
  { code: 'r', name: 'Reset' },
] as const;

// Default MOTD text color (white) used until a color code is encountered.
export const DEFAULT_COLOR = '#FFFFFF';

// Convert a string using & codes to § (section sign) codes.
function ampToSection(text: string): string {
  return text
    .replace(
      /&#([0-9a-fA-F]{6})/g,
      (_, h: string) =>
        '§x' +
        h
          .split('')
          .map((d) => '§' + d)
          .join('')
    )
    .replace(/&([0-9a-fk-orxA-FK-ORX])/g, '§$1');
}

export type MotdFormat = 'properties' | 'section' | 'amp' | 'minimessage';

const MINIMESSAGE_COLOR_BY_HEX: Record<string, string> = Object.fromEntries(
  MC_COLORS.map((c) => [
    c.hex.toUpperCase(),
    c.name.toLowerCase().replace(/ /g, '_'),
  ])
);

// Minecraft Java server-list MOTD line width in pixels (default bitmap font).
export const MOTD_MAX_WIDTH_PX = 270;
const SPACE_WIDTH_PX = 4;

// Glyph widths including the 1px inter-character gap in Minecraft's default font.
const MC_CHAR_WIDTHS: Record<string, number> = {
  ' ': 4,
  '!': 2,
  ',': 2,
  '.': 2,
  ':': 2,
  ';': 2,
  i: 2,
  '|': 2,
  "'": 3,
  '`': 3,
  l: 3,
  I: 4,
  '[': 4,
  ']': 4,
  t: 4,
  '"': 5,
  '(': 5,
  ')': 5,
  '*': 5,
  '<': 5,
  '>': 5,
  f: 5,
  k: 5,
  '{': 5,
  '}': 5,
  '@': 7,
  '~': 7,
};

/** Measure the rendered pixel width of a formatted MOTD line in Minecraft's default font. */
export function measureMotdLineWidth(line: string): number {
  const runs = parseMotdLine(line);
  let width = 0;
  for (const run of runs) {
    const boldExtra = run.style.bold ? 1 : 0;
    for (const char of run.text) {
      width += (MC_CHAR_WIDTHS[char] ?? 6) + boldExtra;
    }
  }
  return width;
}

/**
 * Center an MOTD line for Minecraft's 270px server-list width by prepending
 * unformatted spaces. Existing leading spaces are stripped first so centering
 * is idempotent.
 */
export function centerMotdLine(
  line: string,
  targetPx: number = MOTD_MAX_WIDTH_PX
): string {
  const trimmed = line.replace(/^ +/, '');
  if (!trimmed) return '';
  const width = measureMotdLineWidth(trimmed);
  const padSpaces = Math.max(
    0,
    Math.round((targetPx - width) / 2 / SPACE_WIDTH_PX)
  );
  return ' '.repeat(padSpaces) + trimmed;
}

/** Convert a single MOTD line (legacy &/§ or hex) into MiniMessage markup. */
export function motdLineToMiniMessage(line: string): string {
  const runs = parseMotdLine(line);
  return runs
    .map((run) => {
      let content = run.text.replace(/</g, '\\<');
      if (run.style.obfuscated) content = `<obfuscated>${content}</obfuscated>`;
      if (run.style.strikethrough)
        content = `<strikethrough>${content}</strikethrough>`;
      if (run.style.underline) content = `<underlined>${content}</underlined>`;
      if (run.style.italic) content = `<italic>${content}</italic>`;
      if (run.style.bold) content = `<bold>${content}</bold>`;

      const upperHex = run.style.color.toUpperCase();
      if (upperHex !== DEFAULT_COLOR) {
        const named = MINIMESSAGE_COLOR_BY_HEX[upperHex];
        content = named
          ? `<${named}>${content}</${named}>`
          : `<color:${upperHex}>${content}</color>`;
      }
      return content;
    })
    .join('');
}

// Build the output string for the chosen target format.
export function generateMotdOutput(
  line1: string,
  line2: string,
  format: MotdFormat
): string {
  if (format === 'amp') {
    return line2 ? `${line1}\n${line2}` : line1;
  }

  if (format === 'minimessage') {
    const mm1 = motdLineToMiniMessage(line1);
    return line2 ? `${mm1}\n${motdLineToMiniMessage(line2)}` : mm1;
  }

  const section = line2
    ? `${ampToSection(line1)}\n${ampToSection(line2)}`
    : ampToSection(line1);

  if (format === 'section') return section;

  // server.properties: escape the section sign and newline so the value is ASCII-safe.
  const escaped = section.replace(/§/g, '\\u00A7').replace(/\n/g, '\\n');
  return `motd=${escaped}`;
}
