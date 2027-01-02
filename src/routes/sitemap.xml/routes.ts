import type { SitemapEntry } from './create-sitemap';
import { SERVER_TAGS } from '~/util/serverlist/constants';
import { serverListCanonicalPath } from '~/util/seo';

interface ListingRow {
  slug: string;
  edition: string;
  tags: readonly string[] | null;
  updatedAt: Date | null;
}

/**
 * Every listing page, plus the gamemode and edition views that have at least
 * one server (empty filter pages would only be thin content). Filter URLs use
 * the same canonical form the list page declares.
 */
export function serverListEntries(listings: ListingRow[]): SitemapEntry[] {
  const latest = (rows: ListingRow[]) =>
    rows.reduce<Date | undefined>(
      (max, r) =>
        r.updatedAt && (!max || r.updatedAt > max) ? r.updatedAt : max,
      undefined
    );
  const view = (
    overrides: Partial<Parameters<typeof serverListCanonicalPath>[0]>
  ) =>
    serverListCanonicalPath({
      tag: null,
      edition: 'all',
      version: '',
      page: 1,
      ...overrides,
    });

  const entries: SitemapEntry[] = [];
  for (const edition of ['java', 'bedrock'] as const) {
    const rows = listings.filter(
      (l) => l.edition === edition || l.edition === 'both'
    );
    if (rows.length)
      entries.push({
        loc: view({ edition }),
        priority: 0.6,
        lastmod: latest(rows),
      });
  }
  for (const tag of SERVER_TAGS) {
    const rows = listings.filter((l) => l.tags?.includes(tag));
    if (rows.length)
      entries.push({
        loc: view({ tag }),
        priority: 0.6,
        lastmod: latest(rows),
      });
  }
  for (const l of [...listings].sort((a, b) => a.slug.localeCompare(b.slug)))
    entries.push({
      loc: `/serverlist/${encodeURIComponent(l.slug)}/`,
      priority: 0.5,
      lastmod: l.updatedAt ?? undefined,
    });
  return entries;
}

const excludeRoutes = [
  'sitemap.xml',
  'llms.txt',
  'account-recovery',
  'resources/papertimings',
  'resources/sparkprofile',
  'admin',
  'settings',
  'profile',
  'api',
  'acornmc',
  'plugins/submit',
];

const priorities: Record<string, number> = {
  '/': 1,
  '/plans/': 0.9,
  '/serverlist/': 0.8,
  '/resources/rgb/': 0.8,
  '/resources/rgb/presets/': 0.7,
  '/resources/': 0.6,
  '/docs/': 0.5,
  '/docs/guides/hosting/': 0.8,
};

/** Turns `/src/routes/docs/games/hytale/index@markdown.md` into `/docs/games/hytale/`. */
export function fileToRoute(file: string): string | null {
  const dir = file.replace(/^\/src\/routes/, '').replace(/\/index[^/]*$/, '');
  const parts = dir.split('/').filter(Boolean);
  // Dynamic segments ([id], [...404]) have no fixed URL.
  if (parts.some((p) => p.startsWith('['))) return null;
  // (group) folders don't appear in the URL.
  const path = parts.filter((p) => !/^\(.*\)$/.test(p)).join('/');
  return path ? `/${path}/` : '/';
}

export function sitemapRoutes(
  files: string[],
  lastmod: (route: string) => Date | undefined = () => undefined
): SitemapEntry[] {
  const routes = new Set<string>();
  for (const file of files) {
    const route = fileToRoute(file);
    if (!route) continue;
    if (excludeRoutes.some((exclude) => route.startsWith(`/${exclude}/`)))
      continue;
    routes.add(route);
  }
  return [...routes].sort().map((loc) => {
    const match = Object.keys(priorities)
      .filter((key) => (key === '/' ? loc === '/' : loc.startsWith(key)))
      .sort((a, b) => b.length - a.length)[0];
    return {
      loc,
      priority: match ? priorities[match] : 0.5,
      lastmod: lastmod(loc),
    };
  });
}
