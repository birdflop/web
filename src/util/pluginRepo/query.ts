import {
  CATEGORIES,
  GAME_VERSIONS,
  PLATFORMS,
  type Category,
  type GameVersion,
  type Platform,
  type PluginVersion,
  type RepoPlugin,
} from './types';

export const SORTS = {
  relevance: 'Relevance',
  downloads: 'Downloads',
  updated: 'Recently updated',
  newest: 'Newest',
} as const;
export type Sort = keyof typeof SORTS;

export const PER_PAGE_OPTIONS = [5, 10, 20, 50];
const DEFAULT_PER_PAGE = 10;

export interface PluginQuery {
  search: string;
  categories: Category[];
  platforms: Platform[];
  versions: GameVersion[];
  openSource: boolean;
  sort: Sort;
  page: number;
  perPage: number;
}

/** The known values in a comma-separated parameter. */
function list<T extends string>(
  value: string | null,
  known: readonly string[]
): T[] {
  return (value ?? '').split(',').filter((v) => known.includes(v)) as T[];
}

export function parsePluginQuery(params: URLSearchParams): PluginQuery {
  const sort = params.get('sort') ?? '';
  const page = Number(params.get('page'));
  const perPage = Number(params.get('perPage'));
  return {
    search: (params.get('search') ?? '').slice(0, 100),
    categories: list(params.get('category'), Object.keys(CATEGORIES)),
    platforms: list(params.get('platform'), Object.keys(PLATFORMS)),
    versions: list(params.get('version'), GAME_VERSIONS),
    openSource: params.get('openSource') === 'true',
    sort: Object.hasOwn(SORTS, sort) ? (sort as Sort) : 'relevance',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    perPage: PER_PAGE_OPTIONS.includes(perPage) ? perPage : DEFAULT_PER_PAGE,
  };
}

export function pluginPlatforms(plugin: RepoPlugin): Platform[] {
  const used = new Set(plugin.versions.flatMap((v) => v.platforms));
  return (Object.keys(PLATFORMS) as Platform[]).filter((p) => used.has(p));
}

export function pluginGameVersions(plugin: RepoPlugin): GameVersion[] {
  const used = new Set(plugin.versions.flatMap((v) => v.gameVersions));
  return GAME_VERSIONS.filter((v) => used.has(v));
}

/** How well a plugin matches a search; 0 is no match. */
function score(plugin: RepoPlugin, search: string): number {
  const name = plugin.name.toLowerCase();
  if (name === search) return 4;
  if (name.startsWith(search)) return 3;
  if (name.includes(search)) return 2;
  return [plugin.summary, plugin.author]
    .join(' ')
    .toLowerCase()
    .includes(search)
    ? 1
    : 0;
}

export function queryPlugins(plugins: RepoPlugin[], query: PluginQuery) {
  const search = query.search.trim().toLowerCase();
  const matches = plugins.filter(
    (plugin) =>
      (!search || score(plugin, search) > 0) &&
      // Categories narrow the list; platforms and versions are alternatives.
      query.categories.every((c) => plugin.categories.includes(c)) &&
      (!query.openSource || plugin.license !== 'All Rights Reserved') &&
      // One build has to fit both, or the plugin can't be used.
      plugin.versions.some(
        (v) =>
          (!query.platforms.length ||
            query.platforms.some((p) => v.platforms.includes(p))) &&
          (!query.versions.length ||
            query.versions.some((g) => v.gameVersions.includes(g)))
      )
  );

  const byDownloads = (a: RepoPlugin, b: RepoPlugin) =>
    b.downloads - a.downloads;
  const order: Record<Sort, (a: RepoPlugin, b: RepoPlugin) => number> = {
    relevance: (a, b) =>
      (search ? score(b, search) - score(a, search) : 0) || byDownloads(a, b),
    downloads: byDownloads,
    updated: (a, b) => b.updated.localeCompare(a.updated),
    newest: (a, b) => b.created.localeCompare(a.created),
  };
  matches.sort(order[query.sort]);

  const totalPages = Math.max(1, Math.ceil(matches.length / query.perPage));
  const page = Math.min(query.page, totalPages);
  return {
    total: matches.length,
    totalPages,
    page,
    rows: matches.slice((page - 1) * query.perPage, page * query.perPage),
  };
}

/** The newest version that runs on a server, preferring full releases. */
export function pickVersion(
  plugin: RepoPlugin,
  platform: Platform,
  gameVersion: string
): PluginVersion | undefined {
  const fits = plugin.versions.filter(
    (v) =>
      v.platforms.includes(platform) &&
      (v.gameVersions as string[]).includes(gameVersion)
  );
  return fits.find((v) => v.channel === 'release') ?? fits[0];
}

/** "26.1–26.4.1", or one version when there is only one. */
export function versionRange(versions: string[]): string {
  const newest = versions[0];
  const oldest = versions[versions.length - 1];
  return newest === oldest ? (newest ?? '') : `${oldest}–${newest}`;
}

/** Pages that live under /plugins/ themselves. */
export const RESERVED_SLUGS = ['submit', 'upload'];

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
export const formatCount = (n: number) => compact.format(n);

export function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const relative = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });
export function timeAgo(iso: string, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));
  if (days < 7) return relative.format(-days, 'day');
  if (days < 30) return relative.format(-Math.floor(days / 7), 'week');
  if (days < 365) return relative.format(-Math.floor(days / 30), 'month');
  return relative.format(-Math.floor(days / 365), 'year');
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
