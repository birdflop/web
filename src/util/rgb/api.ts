import {
  type ColorStop,
  disperseColors,
  FORMAT_KEYS,
} from '@birdflop/rgbirdflop';
import { parseParams } from '../dataUtils';

export function parseRgbQuery(query: URLSearchParams) {
  const raw = Object.fromEntries(query);
  // The website parser only recognizes keys in rgbDefaults. Translate API
  // aliases before parsing JSON, and handle the API-only switches separately.
  if (raw.colorformat || raw.format)
    raw.colorFormat ??= raw.colorformat ?? raw.format;
  if (raw.shadowcolors) raw.shadowColors ??= raw.shadowcolors;

  const { params, errors } = parseParams(raw, 'rgb');
  if (errors.length) throw new Error(errors.join('; '));
  for (const key of [...FORMAT_KEYS, 'silent']) {
    if (raw[key] !== undefined) params[key] = raw[key] === 'true';
  }
  return params;
}

function isHex(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^#?(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(value)
  );
}

// Single-color and MiniMessage output write the supplied hex value directly.
function expandHex(hex: string) {
  const digits = hex.replace(/^#/, '');
  return '#' + (digits.length <= 4 ? digits.replace(/./g, '$&$&') : digits);
}

function isStop(value: unknown): value is ColorStop {
  return (
    typeof value === 'object' &&
    value !== null &&
    'hex' in value &&
    isHex(value.hex) &&
    'pos' in value &&
    typeof value.pos === 'number' &&
    Number.isFinite(value.pos)
  );
}

export function parseColorStops(input: unknown, field: string): ColorStop[] {
  if (Array.isArray(input) && input.length) {
    const colors: unknown[] = input;
    if (colors.every(isStop))
      return colors.map((stop) => ({ ...stop, hex: expandHex(stop.hex) }));
    if (colors.every(isHex)) {
      return disperseColors(
        colors.map((hex) => ({
          hex: expandHex(hex),
          pos: 0,
        }))
      );
    }
  }
  throw new Error(
    `${field} must be a non-empty array of hex strings or color stops.`
  );
}
