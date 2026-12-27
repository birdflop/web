import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import type { ServerStatus } from '@birdflop/mc-status';
import { type AppDatabase, servers, serverStatusHourly } from '~/util/db';
import {
  getServerHistory,
  pruneServerHistory,
  recordHistoryQuery,
} from '../history';
import { refreshStoredStatuses } from '../status';
import {
  formatUptime,
  historyPoints,
  summarizeHistory,
} from '../historySeries';

const HOUR = 60 * 60 * 1000;
const hour = (n: number, checks = 1, onlineChecks = 1, playersSum = 0) => ({
  hour: n,
  checks,
  onlineChecks,
  playersSum,
  playersPeak: playersSum,
});

describe('summarizeHistory', () => {
  it('is null without data', () => {
    expect(summarizeHistory([])).toBeNull();
  });

  it('keeps unpolled hours unknown and offline hours at zero', () => {
    const history = summarizeHistory(
      [hour(10, 2, 2, 7), hour(12, 2, 0, 0)],
      13 * HOUR
    )!;
    expect(history.from).toBe(10 * HOUR);
    expect(history.avg).toEqual([3.5, null, 0, null]);
    expect(history.peak).toEqual([7, null, 0, null]);
    expect(history.avgPlayers).toBe(3.5);
    expect(history.peakPlayers).toBe(7);
  });

  it('reports uptime only after a day of tracked hours', () => {
    const rows = Array.from({ length: 24 }, (_, i) =>
      hour(i, 4, i < 12 ? 4 : 2)
    );
    expect(summarizeHistory(rows.slice(1), 24 * HOUR)!.uptimePct).toBeNull();
    expect(summarizeHistory(rows, 24 * HOUR)!.uptimePct).toBe(75);
  });
});

describe('historyPoints', () => {
  it('takes the latest hours and merges them, ignoring gaps', () => {
    const points = historyPoints(
      {
        from: 0,
        avg: [99, 2, 4, null, null, 6, null],
        peak: [99, 3, 9, null, null, 8, null],
      },
      6,
      2
    );
    expect(points).toEqual([
      { at: HOUR, avg: 3, peak: 9 },
      { at: 3 * HOUR, avg: null, peak: null },
      { at: 5 * HOUR, avg: 6, peak: 8 },
    ]);
  });
});

describe('formatUptime', () => {
  it('does not round up to 100%', () => {
    expect(formatUptime(100)).toBe('100%');
    expect(formatUptime(99.99)).toBe('99.9%');
  });
});

describe('stored history', () => {
  let db: AppDatabase;
  const status = (players: number) =>
    ({ online: true, players: { online: players, max: 20 } }) as ServerStatus;

  beforeEach(async () => {
    const local = drizzle(new Database(':memory:'));
    migrate(local, { migrationsFolder: 'drizzle/migrations' });
    db = local as unknown as AppDatabase;
    await db
      .insert(servers)
      .values({ id: 1, name: 'a', slug: 'a', description: 'a' });
  });

  it('folds polls from one hour into one row', async () => {
    const at = new Date(Math.floor(Date.now() / HOUR) * HOUR);
    await recordHistoryQuery(db, 1, status(3), at);
    await recordHistoryQuery(db, 1, status(9), at);
    await recordHistoryQuery(db, 1, null, at);
    expect(await db.select().from(serverStatusHourly).all()).toEqual([
      {
        serverId: 1,
        hour: at.getTime() / HOUR,
        checks: 3,
        onlineChecks: 2,
        playersSum: 12,
        playersPeak: 9,
      },
    ]);
    expect((await getServerHistory(db, 1))?.avg).toEqual([6]);
  });

  it('is written by the status poll in the same batch', async () => {
    // D1's batch(); the local driver has no equivalent.
    let batched = 0;
    Object.assign(db, {
      batch: (queries: PromiseLike<unknown>[]) => {
        batched = queries.length;
        return Promise.all(queries);
      },
    });
    // No address, so the poll records it as offline without a ping.
    expect(await refreshStoredStatuses(db)).toBe(1);
    expect(batched).toBe(2);
    expect(await db.select().from(serverStatusHourly).all()).toMatchObject([
      { serverId: 1, checks: 1, onlineChecks: 0, playersPeak: 0 },
    ]);
  });

  it('prunes rows past the window and keeps the rest', async () => {
    const now = Date.now();
    await recordHistoryQuery(db, 1, status(1), new Date(now - 30 * 24 * HOUR));
    await recordHistoryQuery(db, 1, status(2), new Date(now - 29 * 24 * HOUR));
    await pruneServerHistory(db, now);
    const rows = await db.select().from(serverStatusHourly).all();
    expect(rows.map((r) => r.playersSum)).toEqual([2]);
  });
});
