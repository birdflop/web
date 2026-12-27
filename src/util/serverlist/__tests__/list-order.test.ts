import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  type AppDatabase,
  servers,
  serverStatus,
  serverVotes,
} from '~/util/db';
import { queryServers, type ServerListParams } from '../queries';
import type { ServerSort } from '../constants';

const HOUR = 60 * 60 * 1000;
const now = Date.now();

// Listed oldest first. `checked` is the age of the last poll in ms; a listing
// without one has never been polled.
const listings = [
  { name: 'online-few', votes: 1, online: true, players: 50, checked: 0 },
  { name: 'online-many', votes: 3, online: true, players: 5, checked: 0 },
  { name: 'unpolled', votes: 2 },
  {
    name: 'featured-online',
    votes: 0,
    online: true,
    checked: 0,
    featured: true,
  },
  { name: 'offline', votes: 6, online: false, checked: 0 },
  { name: 'stale', votes: 5, online: true, players: 99, checked: 2 * HOUR },
  {
    name: 'featured-offline',
    votes: 0,
    online: false,
    checked: 0,
    featured: true,
  },
];

let db: AppDatabase;

beforeAll(async () => {
  const local = drizzle(new Database(':memory:'));
  migrate(local, { migrationsFolder: 'drizzle/migrations' });
  // Same query builder as D1; only the driver differs.
  db = local as unknown as AppDatabase;

  for (const [i, l] of listings.entries()) {
    const id = i + 1;
    await db.insert(servers).values({
      id,
      name: l.name,
      slug: l.name,
      description: l.name,
      featured: l.featured ?? false,
      createdAt: new Date(now + i * 1000),
      updatedAt: new Date(now),
    });
    if (l.checked !== undefined) {
      await db.insert(serverStatus).values({
        serverId: id,
        online: l.online,
        players: l.players ?? 0,
        edition: 'java',
        host: 'example.com',
        checkedAt: new Date(now - l.checked),
      });
    }
    for (let v = 0; v < l.votes; v++) {
      await db.insert(serverVotes).values({
        serverId: id,
        username: `voter${v}`,
        createdAt: new Date(now),
      });
    }
  }
});

async function names(sort: ServerSort, extra: Partial<ServerListParams> = {}) {
  const { rows } = await queryServers(db, {
    page: 1,
    perPage: 20,
    search: '',
    edition: 'all',
    tag: null,
    sort,
    onlineOnly: false,
    version: '',
    ...extra,
  });
  return rows.map((r) => r.name);
}

describe('server list order', () => {
  const byVotes = [
    'featured-online',
    'online-many',
    'unpolled',
    'online-few',
    'featured-offline',
    'offline',
    'stale',
  ];

  it('puts offline and stale listings last when sorting by votes', async () => {
    expect(await names('votes')).toEqual(byVotes);
    expect(await names('allTimeVotes')).toEqual(byVotes);
  });

  it('puts them last when sorting by newest', async () => {
    expect(await names('newest')).toEqual([
      'featured-online',
      'unpolled',
      'online-many',
      'online-few',
      'featured-offline',
      'stale',
      'offline',
    ]);
  });

  it('puts them last when sorting by players', async () => {
    expect(await names('players')).toEqual([
      'featured-online',
      'online-few',
      'online-many',
      'unpolled',
      'featured-offline',
      'offline',
      'stale',
    ]);
  });

  it('keeps the order across pages', async () => {
    expect(await names('votes', { perPage: 4, page: 2 })).toEqual(
      byVotes.slice(4)
    );
  });
});
