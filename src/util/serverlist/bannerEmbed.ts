// Embed codes for the banner. Free of database imports so the owner's panel
// can build them in the browser.

import { absoluteUrl } from '~/util/seo';

export const BANNER_THEMES = { dark: 'Dark', light: 'Light' } as const;
export type BannerTheme = keyof typeof BANNER_THEMES;

export function isBannerTheme(value: unknown): value is BannerTheme {
  return typeof value === 'string' && Object.hasOwn(BANNER_THEMES, value);
}

export function bannerPath(serverId: number, theme: BannerTheme): string {
  return `/serverlist/id/${serverId}/banner.svg${theme === 'dark' ? '' : `?theme=${theme}`}`;
}

/** Ready-to-paste codes. The name is owner-written, so each one escapes it. */
export function bannerEmbeds(
  serverId: number,
  name: string,
  theme: BannerTheme
) {
  const image = absoluteUrl(bannerPath(serverId, theme));
  const link = absoluteUrl(`/serverlist/id/${serverId}/`);
  const alt = `Vote for ${name} on Birdflop`;
  const html = alt
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return {
    HTML: `<a href="${link}"><img src="${image}" alt="${html}" width="468" height="60"></a>`,
    Markdown: `[![${alt.replace(/[\\[\]]/g, '\\$&')}](${image})](${link})`,
    BBCode: `[url=${link}][img]${image}[/img][/url]`,
  };
}
