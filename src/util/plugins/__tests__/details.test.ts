import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import {
  clearPluginDetailsCache,
  DETAILS_CACHE_MAX_ENTRIES,
  getPluginDetails,
  pluginDetailsCacheSize,
} from '../details';
import type { PluginsType } from '../types';

beforeEach(() => {
  clearPluginDetailsCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getPluginDetails caching and deduplication', () => {
  it('deduplicates missing Modrinth IDs before fetching and serves subsequent calls from cache', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify([
            {
              id: 'abc123',
              slug: 'coreprotect',
              title: 'CoreProtect',
              icon_url: 'https://cdn.modrinth.com/icon.png',
            },
          ]),
          { status: 200 }
        )
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const plugins: PluginsType = {
      a: { id: 'abc123', type: 'modrinth' },
      b: { id: 'abc123', type: 'modrinth' },
    };

    const first = await getPluginDetails(plugins);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestedUrl = String(
      (fetchMock.mock.calls as unknown as [string][])[0][0]
    );
    expect(decodeURIComponent(requestedUrl)).toContain('["abc123"]');
    expect(first).toHaveLength(2);
    expect(first[0].name).toBe('CoreProtect');
    expect(first[1].name).toBe('CoreProtect');

    // Second call hits cache without fetching
    const second = await getPluginDetails(plugins);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second[0].name).toBe('CoreProtect');
  });

  it('caps detailsCache at DETAILS_CACHE_MAX_ENTRIES using LRU eviction', async () => {
    const fetchMock = vi.fn((url: string) => {
      const parsed = new URL(url);
      const ids = JSON.parse(
        parsed.searchParams.get('ids') ?? '[]'
      ) as string[];
      return Promise.resolve(
        new Response(
          JSON.stringify(
            ids.map((id) => ({
              id,
              title: `Plugin ${id}`,
            }))
          ),
          { status: 200 }
        )
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const plugins: PluginsType = {};
    for (let i = 0; i < DETAILS_CACHE_MAX_ENTRIES + 40; i++) {
      const id = `plugin-${i}`;
      plugins[id] = { id, type: 'modrinth' };
    }

    const result = await getPluginDetails(plugins);
    expect(result).toHaveLength(DETAILS_CACHE_MAX_ENTRIES + 40);
    expect(result[0].name).toBe('Plugin plugin-0');
    expect(pluginDetailsCacheSize()).toBe(DETAILS_CACHE_MAX_ENTRIES);
  });

  it('drops non-http(s) URLs from stored plugin metadata', async () => {
    const plugins: PluginsType = {
      custom: {
        id: 'custom',
        type: 'misc',
        name: 'Custom',
        url: 'javascript:alert(1)',
        iconUrl: 'data:text/html,<script>',
      },
    };
    const [detail] = await getPluginDetails(plugins);
    expect(detail.url).toBeUndefined();
    expect(detail.iconUrl).toBeUndefined();
  });
});
