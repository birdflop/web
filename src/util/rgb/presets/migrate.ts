import { rgbPreset } from '.';
import {
  colorFormats,
  combinedDefaults,
  type Formatting,
} from '@birdflop/rgbirdflop';
import { getClientCookies } from '~/util/dataUtils';

function normalizeV2(preset: Record<string, unknown>) {
  const { prefix, format, formatchar, ...rest } = preset;
  if (typeof format === 'string' && format) {
    rest.format = colorFormats.find((f) => f.color === format) ?? {
      color: format,
      char: formatchar,
    };
  }
  if (typeof prefix === 'string' && prefix) rest.prefixsuffix = `${prefix}$t`;
  return rest;
}

const formattingKeys = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'obfuscate',
] as const;

export function migrateBetweenVersions(
  preset: Record<string, unknown>
): rgbPreset | undefined {
  if (preset.version != 2 && preset.version != 3 && preset.version != 4) return;

  // loadPreset normalizes string colors for every version. The remaining
  // legacy settings have the same shape in v3 and v4.
  const {
    shadowcolors: shadowColors,
    format: colorFormat,
    colorlength: colorLength,
    prefixsuffix: prefixSuffix,
    trimspaces: trimSpaces,
    ...rest
  } = preset.version == 2 ? normalizeV2(preset) : preset;

  const baseFormatting: Formatting = {};
  for (const key of formattingKeys) {
    if (rest[key]) baseFormatting[key] = true;
    delete rest[key];
  }

  const migrated: rgbPreset = { ...rest, version: combinedDefaults.version };
  if (Object.keys(baseFormatting).length)
    migrated.baseFormatting = baseFormatting;
  if (shadowColors)
    migrated.shadowColors = shadowColors as rgbPreset['shadowColors'];
  if (colorFormat)
    migrated.colorFormat = colorFormat as rgbPreset['colorFormat'];
  if (typeof colorLength === 'number') migrated.colorLength = colorLength;
  if (typeof prefixSuffix === 'string' && prefixSuffix)
    migrated.prefixSuffix = prefixSuffix;
  if (typeof trimSpaces === 'boolean') migrated.trimSpaces = trimSpaces;
  return migrated;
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
