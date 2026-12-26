import { rgbPreset } from '.';
import { colorFormats, combinedDefaults } from '@birdflop/rgbirdflop';
import { getClientCookies } from '~/util/dataUtils';

export function migrateBetweenVersions(
  preset: Record<string, unknown>
): rgbPreset | undefined {
  if (preset.version == 2) {
    const { prefix, format, formatchar, ...rest } = preset;
    preset = rest;
    if (typeof format === 'string' && format) {
      preset.format = colorFormats.find((f) => f.color === format) ?? {
        color: format,
        char: formatchar,
      };
    }
    if (typeof prefix === 'string' && prefix)
      preset.prefixsuffix = `${prefix}$t`;
  } else if (preset.version != 3 && preset.version != 4) return;

  // loadPreset normalizes string colors for every version. The remaining
  // legacy settings have the same shape in v3 and v4.
  const {
    bold,
    italic,
    underline,
    strikethrough,
    obfuscate,
    shadowcolors: shadowColors,
    format: colorFormat,
    colorlength: colorLength,
    prefixsuffix: prefixSuffix,
    trimspaces: trimSpaces,
    ...rest
  } = preset;

  // move formatting
  const baseFormatting =
    bold || italic || underline || strikethrough || obfuscate
      ? {
          ...(bold ? { bold: Boolean(bold) } : {}),
          ...(italic ? { italic: Boolean(italic) } : {}),
          ...(underline ? { underline: Boolean(underline) } : {}),
          ...(strikethrough ? { strikethrough: Boolean(strikethrough) } : {}),
          ...(obfuscate ? { obfuscate: Boolean(obfuscate) } : {}),
        }
      : undefined;

  return {
    ...(rest as Partial<rgbPreset>),
    version: combinedDefaults.version,
    ...(shadowColors
      ? { shadowColors: shadowColors as rgbPreset['shadowColors'] }
      : {}),
    ...(colorFormat
      ? { colorFormat: colorFormat as rgbPreset['colorFormat'] }
      : {}),
    ...(typeof colorLength === 'number' ? { colorLength } : {}),
    ...(baseFormatting ? { baseFormatting } : {}),
    ...(prefixSuffix
      ? { prefixSuffix: prefixSuffix as rgbPreset['prefixSuffix'] }
      : {}),
    ...(typeof trimSpaces === 'boolean' ? { trimSpaces } : {}),
  };
}

export function migratePresetsFromCookies(savedPresets: rgbPreset[]) {
  const cookie = getClientCookies();
  if (cookie['presets']) {
    const cookiePresets = decodeURIComponent(cookie['presets']);
    const parsed = JSON.parse(cookiePresets) as { savedPresets?: rgbPreset[] };
    const privatePresetsFromCookie = parsed?.savedPresets || [];
    savedPresets = savedPresets.concat(privatePresetsFromCookie);
    // remove cookie
    document.cookie =
      'presets=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  }
  localStorage.setItem('privatePresets', JSON.stringify(savedPresets));
}
