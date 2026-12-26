// Utilities for the MOTD Designer resource and MOTD rendering (MotdText).
// Parsing (legacy &/§ codes, hex, spread hex, the MiniMessage subset and our
// own HTML) lives in @birdflop/mc-status so the server-list status pipeline
// and the designer share one implementation; this module adds the designer's
// palette metadata and output encoders.

import {
  MC_COLORS as BASE_MC_COLORS,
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

export type MotdFormat = 'properties' | 'section' | 'amp';

// Build the output string for the chosen target format.
export function generateMotdOutput(
  line1: string,
  line2: string,
  format: MotdFormat
): string {
  if (format === 'amp') {
    return line2 ? `${line1}\n${line2}` : line1;
  }

  const section = line2
    ? `${ampToSection(line1)}\n${ampToSection(line2)}`
    : ampToSection(line1);

  if (format === 'section') return section;

  // server.properties: escape the section sign and newline so the value is ASCII-safe.
  const escaped = section.replace(/§/g, '\\u00A7').replace(/\n/g, '\\n');
  return `motd=${escaped}`;
}
