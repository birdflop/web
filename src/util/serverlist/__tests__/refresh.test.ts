import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import {
  type AppDatabase,
  servers,
  serverStatus,
  serverStatusHourly,
} from '~/util/db';
import { refreshStoredStatuses, STORED_STATUS_MAX_AGE_MS } from '../status';

const pingJava = vi.hoisted(() => vi.fn());
vi.mock('@birdflop/mc-status', async (original) => ({
  ...(await original<typeof import('@birdflop/mc-status')>()),
  pingJava,
}));

describe('refreshStoredStatuses', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    // The API fallback fails too, so a failed ping is a missed poll.
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
    const local = drizzle(new Database(':memory:'));
    migrate(local, { migrationsFolder: 'drizzle/migrations' });
    db = local as unknown as AppDatabase;
    // D1's batch(); the local driver has no equivalent.
    Object.assign(db, {
      batch: (queries: PromiseLike<unknown>[]) => Promise.all(queries),
    });
    await db.insert(servers).values({
      id: 1,
      name: 'a',
      slug: 'a',
      description: 'a',
      javaHost: 'play.example.com',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    pingJava.mockReset();
  });

  /** Poll once and return the stored row. */
  const poll = async (up: boolean) => {
    if (up) {
      pingJava.mockResolvedValueOnce({
        online: true,
        players: { online: 7, max: 20 },
        version: { name: 'Paper 1.21' },
        motd: null,
        favicon: null,
      });
    } else pingJava.mockRejectedValueOnce(new Error('timeout'));
    // A negative age makes a listing that was only just polled due again.
    expect(await refreshStoredStatuses(db, { minAgeMs: -1000 })).toBe(1);
    return (await db.select().from(serverStatus).get())!;
  };
  const checks = async () => {
    const rows = await db.select().from(serverStatusHourly).all();
    return [
      rows.reduce((n, r) => n + r.checks, 0),
      rows.reduce((n, r) => n + r.onlineChecks, 0),
    ];
  };

  it('takes two missed polls in a row to go offline', async () => {
    expect(await poll(true)).toMatchObject({ online: true, missed: false });
    expect(await poll(false)).toMatchObject({
      online: true,
      players: 7,
      missed: true,
    });
    expect(await checks()).toEqual([1, 1]);
    expect(await poll(false)).toMatchObject({ online: false, missed: false });
    expect(await poll(false)).toMatchObject({ online: false, missed: false });
    expect(await checks()).toEqual([3, 1]);
  });

  it('forgets a missed poll once one succeeds', async () => {
    await poll(true);
    await poll(false);
    expect(await poll(true)).toMatchObject({ online: true, missed: false });
    expect(await poll(false)).toMatchObject({ online: true, missed: true });
    expect(await checks()).toEqual([2, 2]);
  });

  it('is offline at once when never seen online, or not recently', async () => {
    expect(await poll(false)).toMatchObject({ online: false });
    await poll(true);
    await db.update(serverStatus).set({
      checkedAt: new Date(Date.now() - STORED_STATUS_MAX_AGE_MS - 1000),
    });
    expect(await poll(false)).toMatchObject({ online: false });
  });
});
