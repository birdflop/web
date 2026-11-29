import type { SitemapEntry } from './create-sitemap';

const excludeRoutes = [
  'sitemap.xml',
  'resources/papertimings',
  'resources/sparkprofile',
  'serverlist/submit',
  'admin',
  'settings',
  'profile',
  'api',
  'acornmc',
];

const priorities: Record<string, number> = {
  '/': 1,
  '/plans/': 0.9,
  '/resources/rgb/': 0.8,
  '/resources/rgb/presets/': 0.7,
  '/resources/': 0.6,
  '/docs/': 0.5,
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

export function sitemapRoutes(files: string[]): SitemapEntry[] {
  const routes = new Set<string>();
  for (const file of files) {
    const route = fileToRoute(file);
    if (!route) continue;
    if (excludeRoutes.some((exclude) => route.includes(exclude))) continue;
    routes.add(route);
  }
  return [...routes].sort().map((loc) => {
    const match = Object.keys(priorities)
      .filter((key) => (key === '/' ? loc === '/' : loc.startsWith(key)))
      .sort((a, b) => b.length - a.length)[0];
    return { loc, priority: match ? priorities[match] : 0.5 };
  });
}
