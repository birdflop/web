import { ModrinthPlugin } from './ModrinthPlugin';
import type { PluginType } from './ServerPlugin';
import { SpigotPlugin } from './SpigotPlugin';
import type { ModrinthProjectData, PluginsType } from './types';

// Only what the server page shows: title, icon and link. Stored
// plugins keep just id/type/currentVersion, so these are looked up.
export type PluginDetails = Pick<
  PluginType,
  'id' | 'type' | 'name' | 'url' | 'iconUrl'
>;

type FetchedDetails = Omit<PluginDetails, 'id' | 'type'>;

const DETAILS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
export const DETAILS_CACHE_MAX_ENTRIES = 512;

const detailsCache = new Map<
  string,
  { timestamp: number; details: FetchedDetails }
>();

const cacheKey = (type: string, id: string | number) => `${type}:${id}`;

function cacheGet(key: string, now: number): FetchedDetails | undefined {
  const hit = detailsCache.get(key);
  if (!hit) return undefined;
  detailsCache.delete(key);
  if (now - hit.timestamp >= DETAILS_CACHE_TTL_MS) return undefined;
  detailsCache.set(key, hit);
  return hit.details;
}

function cacheSet(key: string, details: FetchedDetails, now: number): void {
  detailsCache.delete(key);
  detailsCache.set(key, { timestamp: now, details });
  while (detailsCache.size > DETAILS_CACHE_MAX_ENTRIES) {
    const oldest = detailsCache.keys().next().value;
    if (oldest === undefined) break;
    detailsCache.delete(oldest);
  }
}

export function clearPluginDetailsCache(): void {
  detailsCache.clear();
}

export function pluginDetailsCacheSize(): number {
  return detailsCache.size;
}

// These end up as href/src on the public listing page, so anything that
// isn't plain http(s) (e.g. a stored javascript: URL) is dropped.
function httpUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

const pluginPageUrl = (plugin: PluginType) => {
  if (plugin.type === 'modrinth')
    return `https://modrinth.com/plugin/${encodeURIComponent(plugin.id)}`;
  if (plugin.type === 'spigot')
    return `https://www.spigotmc.org/resources/${encodeURIComponent(plugin.id)}`;
  return httpUrl(plugin.url);
};

function pickDetails(plugin: PluginType): FetchedDetails {
  return {
    name: plugin.name,
    url: pluginPageUrl(plugin),
    iconUrl: httpUrl(plugin.iconUrl),
  };
}

// Modrinth has a bulk endpoint, so every Modrinth plugin costs one request.
async function fetchModrinth(ids: string[]) {
  const found = new Map<string, FetchedDetails>();
  if (!ids.length) return found;
  const res = await fetch(
    `https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`
  );
  if (!res.ok) return found;
  const projects: (ModrinthProjectData & { slug?: string })[] =
    await res.json();
  for (const project of projects) {
    const details = pickDetails(
      new ModrinthPlugin({ id: project.id }).fromData(project)
    );
    // Plugins added by pasting a link are stored under the slug, not the id.
    found.set(project.id, details);
    if (project.slug) found.set(project.slug, details);
  }
  return found;
}

// Spiget has no bulk endpoint; one request per resource. Ids that don't
// resolve are cached too (as empty details), so bogus ids can't make every
// view refetch them.
async function fetchSpigot(ids: (string | number)[]) {
  const found = new Map<string, FetchedDetails>();
  await Promise.allSettled(
    ids
      .filter((id) => /^\d{1,10}$/.test(String(id)))
      .map(async (id) => {
        found.set(String(id), {});
        const plugin = await new SpigotPlugin({ id }).fetchData();
        // Spiget answers a missing resource with an error body, not a throw.
        if (plugin.name) found.set(String(id), pickDetails(plugin));
      })
  );
  return found;
}

/**
 * Fills stored plugins with display data (name, icon, link).
 * Lookups that fail fall back to the stored fields, so one unreachable
 * platform never breaks the page.
 */
export async function getPluginDetails(
  plugins: PluginsType | null | undefined
): Promise<PluginDetails[]> {
  const list = Object.values(plugins ?? {});
  const now = Date.now();

  const missingModrinth = new Set<string>();
  const missingSpigot = new Set<string | number>();
  const resolved = new Map<string, FetchedDetails>();

  for (const plugin of list) {
    if (plugin.type !== 'modrinth' && plugin.type !== 'spigot') continue;
    const key = cacheKey(plugin.type, plugin.id);
    const cached = cacheGet(key, now);
    if (cached !== undefined) {
      resolved.set(key, cached);
      continue;
    }
    if (plugin.type === 'modrinth') missingModrinth.add(String(plugin.id));
    else missingSpigot.add(plugin.id);
  }

  const [modrinth, spigot] = await Promise.all([
    fetchModrinth([...missingModrinth]).catch(
      () => new Map<string, FetchedDetails>()
    ),
    fetchSpigot([...missingSpigot]),
  ]);
  for (const [id, details] of modrinth) {
    const key = cacheKey('modrinth', id);
    cacheSet(key, details, now);
    resolved.set(key, details);
  }
  for (const [id, details] of spigot) {
    const key = cacheKey('spigot', id);
    cacheSet(key, details, now);
    resolved.set(key, details);
  }

  return list.map((plugin) => {
    const fetched = plugin.type
      ? resolved.get(cacheKey(plugin.type, plugin.id))
      : undefined;
    const stored = pickDetails(plugin);
    return {
      name: fetched?.name ?? plugin.name ?? String(plugin.id),
      url: httpUrl(fetched?.url) ?? stored.url,
      iconUrl: httpUrl(fetched?.iconUrl) ?? stored.iconUrl,
      id: plugin.id,
      type: plugin.type,
    };
  });
}
