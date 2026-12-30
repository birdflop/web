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

export function migratePresetsFromCookies(savedPresets: rgbPreset[] = []) {
  // An existing local list, even an empty one, has already been migrated.
  const stored = localStorage.getItem('privatePresets');
  if (stored !== null) return readPresetList(JSON.parse(stored));

  const cookie = getClientCookies().presets;
  if (!cookie) return savedPresets;

  const parsed = JSON.parse(decodeURIComponent(cookie)) as {
    savedPresets?: unknown;
  } | null;
  const presets = savedPresets.concat(readPresetList(parsed?.savedPresets));

  // Keep the original cookie available if the storage write fails.
  localStorage.setItem('privatePresets', JSON.stringify(presets));
  document.cookie = 'presets=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  return presets;
}

function readPresetList(value: unknown): rgbPreset[] {
  if (
    !Array.isArray(value) ||
    !value.every(
      (item: unknown) =>
        item !== null && typeof item === 'object' && !Array.isArray(item)
    )
  )
    throw new Error('Invalid saved presets');
  return value as rgbPreset[];
}
