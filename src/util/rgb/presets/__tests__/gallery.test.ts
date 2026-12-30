import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { drizzle as proxy } from 'drizzle-orm/sqlite-proxy';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import * as db from '~/util/db';
import { usePresets } from '~/routes/resources/rgb/presets';

vi.mock('~/root', () => ({ defaultDescription: '', generateHead: vi.fn() }));
vi.mock('~/routes/plugin@auth', () => ({ useSession: vi.fn() }));
vi.mock('~/routes/layout', () => ({
  checkAdmin: (event: { admin: boolean }) => event.admin,
  useIsAdmin: vi.fn(),
}));
vi.mock('~/components/rgbirdflop/presets/PresetPreview', () => ({
  default: vi.fn(),
}));
vi.mock('~/components/rgbirdflop/presets/MyPrivatePresets', () => ({
  default: vi.fn(),
}));
vi.mock('~/components/rgbirdflop/RGBirdflop', () => ({ rgbStoreContext: {} }));
vi.mock('~/components/Elements/Nav', () => ({ donateLink: '' }));

const sqlite = new Database(':memory:');
beforeAll(() => {
  const local = drizzle(sqlite);
  migrate(local, { migrationsFolder: 'drizzle/migrations' });
  local
    .insert(db.users)
    .values([{ id: 'alice' }, { id: 'bob' }, { id: 'admin' }])
    .run();
  local
    .insert(db.presets)
    .values(
      ['A', 'B', 'C', 'D'].map((name, index) => ({
        id: index + 1,
        name,
        author: name,
        preset: { text: name },
        userId: ['admin', 'bob', 'alice', 'bob'][index],
        pending: index >= 2,
        createdAt: new Date(1),
      }))
    )
    .run();
  local
    .insert(db.savedPresets)
    .values([
      { userId: 'alice', presetId: 2 },
      { userId: 'bob', presetId: 2 },
      { userId: 'bob', presetId: 4 },
    ])
    .run();

  // Mirror D1's asynchronous rows while using the actual migrations and queries.
  const database = proxy((sql, params: unknown[], method) => {
    // D1's limit; the local database allows more.
    if (/ like /i.test(sql) && params.some((p) => String(p).length > 50))
      return Promise.reject(new Error('LIKE or GLOB pattern too complex'));
    const statement = sqlite.prepare(sql).raw();
    const rows =
      method === 'get' ? statement.get(...params) : statement.all(...params);
    return Promise.resolve({ rows: rows as unknown[] });
  });
  vi.spyOn(db, 'getDB').mockReturnValue(database as unknown as db.AppDatabase);
});
afterAll(() => {
  vi.restoreAllMocks();
  sqlite.close();
});

async function gallery(query = '', id?: string) {
  const { __qrl } = usePresets as unknown as {
    __qrl: (event: unknown) => Promise<ReturnType<typeof usePresets>['value']>;
  };
  const page = await __qrl({
    url: new URL(
      '/resources/rgb/presets/?' + query + '&sortBy=name&sortOrder=asc',
      'https://example.com'
    ),
    sharedMap: new Map([['session', id ? { user: { id } } : undefined]]),
    admin: id === 'admin',
  });
  expect(page.errors).toEqual([]);
  return {
    count: page.presetCount,
    ids: page.publicPresets.map((p) => p.id),
    page: page.page,
    perPage: page.perPage,
  };
}

it('counts the owner’s pending items when paginating the public view', async () => {
  expect(await gallery('perPage=2&page=2', 'alice')).toMatchObject({
    count: 3,
    ids: [3],
  });
});

it('keeps the pending queue limited to the admin view', async () => {
  expect(await gallery('showPending=true')).toMatchObject({
    count: 2,
    ids: [1, 2],
  });
  expect(await gallery('showPending=true', 'admin')).toMatchObject({
    count: 2,
    ids: [3, 4],
  });
});

it('uses the current account’s saves even without a list of IDs in the URL', async () => {
  expect(await gallery('showSaved=true', 'alice')).toMatchObject({
    count: 1,
    ids: [2],
  });
  expect(
    await gallery('showSaved=true&savedPresetIds=1&search=D', 'bob')
  ).toMatchObject({ count: 1, ids: [4] });
});

it('returns no rows for an empty collection', async () => {
  expect(await gallery('showSaved=true', 'admin')).toMatchObject({
    count: 0,
    ids: [],
  });
  expect(await gallery('showSaved=true')).toMatchObject({ count: 0, ids: [] });
});

it('falls back to valid pagination for malformed parameters', async () => {
  expect(await gallery('page=invalid&perPage=invalid')).toMatchObject({
    page: 1,
    perPage: 24,
    ids: [1, 2],
  });
});

it('clamps out-of-range pages and breaks ties by preset ID', async () => {
  expect(
    await gallery('sortBy=saves&perPage=1&page=999', 'alice')
  ).toMatchObject({ page: 3, count: 3, ids: [3] });
  expect(await gallery('page=8&search=absent', 'alice')).toMatchObject({
    page: 1,
    count: 0,
    ids: [],
  });
});

it('searches names in any case, for text of any length', async () => {
  expect(await gallery('search=b')).toMatchObject({ count: 1, ids: [2] });
  expect(await gallery('search=%25')).toMatchObject({ count: 0 });
  expect(await gallery('search=' + 'b'.repeat(60))).toMatchObject({ count: 0 });
});
