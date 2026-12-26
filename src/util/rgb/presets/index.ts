import { combinedDefaults, disperseColors } from '@birdflop/rgbirdflop';
import { migrateBetweenVersions, migratePresetsFromCookies } from './migrate';

export type rgbPreset = Partial<typeof combinedDefaults>;

export function loadPreset(p: string): rgbPreset {
  const preset = JSON.parse(p) as Record<string, unknown>;
  if (!preset || typeof preset !== 'object' || Array.isArray(preset))
    throw new Error('Expected a preset object.');

  // Both older presets and unversioned imports can contain plain hex strings.
  for (const key of ['colors', 'shadowcolors', 'shadowColors']) {
    const colors = preset[key];
    if (
      Array.isArray(colors) &&
      colors.every((c: unknown) => typeof c === 'string')
    ) {
      preset[key] = disperseColors(
        colors.map((hex: string) => ({ hex, pos: 0 }))
      );
    }
  }

  if (preset.version == null || preset.version == combinedDefaults.version)
    return preset;

  const newPreset = migrateBetweenVersions(preset);
  // The admin migration writes this result back to storage. Never replace an
  // unrecognized preset with an empty one.
  if (!newPreset) throw new Error('Unsupported preset version.');

  // remove any properties that are the same as the defaults
  (Object.keys(newPreset) as Array<keyof typeof newPreset>).forEach((key) => {
    if (newPreset[key] === combinedDefaults[key] && key !== 'version') {
      delete newPreset[key];
    }
  });

  return newPreset;
}

/**
 * Reduce a full rgb store down to a storable preset by dropping every key still
 * at its default, so saved presets stay small and pick up future default
 * changes. `version` is always kept — migrations key off it.
 */
export function stripPresetDefaults(store: rgbPreset): rgbPreset {
  const preset: rgbPreset = { ...store };
  (Object.keys(preset) as Array<keyof typeof combinedDefaults>).forEach(
    (key) => {
      if (
        key != 'version' &&
        JSON.stringify(preset[key]) === JSON.stringify(combinedDefaults[key])
      )
        delete preset[key];
    }
  );
  return preset;
}

export function getPresets(): rgbPreset[] {
  let privatePresets: rgbPreset[] = [];

  // try to get presets from localStorage
  const localStoragePresets = localStorage.getItem('privatePresets');

  // if localStorage is empty, try to get presets from cookies
  if (localStoragePresets) {
    const localStoragePresetsParsed = JSON.parse(
      localStoragePresets
    ) as rgbPreset[];
    privatePresets = privatePresets.concat(localStoragePresetsParsed);
  } else {
    migratePresetsFromCookies(privatePresets);
  }

  return privatePresets;
}
