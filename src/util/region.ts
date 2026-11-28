import { isDev } from '@qwik.dev/core';
import type { RequestEventBase } from '@qwik.dev/router';

/**
 * Countries where Google requires a certified consent management platform
 * (the "Birdflop asks for your consent..." popup) before serving ads:
 * the EEA (EU + Iceland, Liechtenstein, Norway), the UK and Switzerland.
 * https://support.google.com/adsense/answer/13554116
 */
export const CONSENT_REQUIRED_COUNTRIES: ReadonlySet<string> = new Set([
  // EU
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE',
  // Rest of the EEA
  'IS', 'LI', 'NO',
  // UK and Switzerland
  'GB', 'CH',
]); // prettier-ignore

export type Region = {
  /** ISO 3166-1 alpha-2 code, or undefined when Cloudflare couldn't tell. */
  country?: string;
  /** ISO 3166-2 subdivision code without the country prefix, e.g. "CA". */
  regionCode?: string;
  /** True when Google AdSense may be loaded without a consent popup. */
  adsenseAllowed: boolean;
  /** True when the site's own cookie banner should be shown. */
  showCookieBanner: boolean;
};

/**
 * Work out the visitor's region from Cloudflare's IP geolocation, which is
 * also what Google uses to decide whether its consent popup is required.
 * Unknown locations (dev, Tor, lookup failures) are treated as needing consent.
 */
export function getRegion({ platform, url }: RequestEventBase): Region {
  const cf = (platform as Partial<QwikRouterPlatform> | undefined)?.request
    ?.cf as { country?: string; regionCode?: string } | undefined;

  let country = cf?.country;
  let regionCode = cf?.regionCode;

  // Local testing: ?country=DE or ?country=US-CA
  const override = isDev ? url.searchParams.get('country') : null;
  if (override) [country, regionCode] = override.toUpperCase().split('-');

  // "XX" = unknown, "T1" = Tor
  if (country && !/^[A-Z]{2}$/.test(country)) country = undefined;
  if (country === 'XX') country = undefined;

  const consentRequired = !country || CONSENT_REQUIRED_COUNTRIES.has(country);
  const isCalifornia = country === 'US' && regionCode === 'CA';

  return {
    country,
    regionCode,
    adsenseAllowed: !consentRequired,
    showCookieBanner: consentRequired || isCalifornia,
  };
}
