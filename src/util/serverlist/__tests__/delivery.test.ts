import { asc, eq } from 'drizzle-orm';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import * as database from '~/util/db';
import {
  serverReports,
  servers,
  serverVotes,
  type ServerVote,
} from '~/util/db';
import { voteForServer } from '../actions';
import { REPORT_COOLDOWN_MS, VOTE_COOLDOWN_MS } from '../constants';
import {
  getDeliverySummary,
  getMissedRewards,
  nextRetryAt,
  retryVoteDeliveries,
} from '../delivery';
import { clearOldIps } from '../retention';
import { sendVotifierV2 } from '../votifier';
import { addServer, createTestDb, requestBy } from './helpers';

vi.mock('../votifier', () => ({ sendVotifierV2: vi.fn() }));
const send = vi.mocked(sendVotifierV2);

const MINUTE = 60 * 1000;
const down = { delivered: false, reason: 'connect' as const, error: 'refused' };
const start = new Date('2026-06-15T12:00:00Z').getTime();

let db: database.AppDatabase;

beforeEach(async () => {
  vi.useFakeTimers({ now: start, toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockReset();
  db = createTestDb();
  vi.spyOn(database, 'getDB').mockReturnValue(db);
  await addServer(db, {
    id: 1,
    votifierHost: 'votes.example.com',
    votifierToken: 'token',
  });
});
afterEach(() => vi.useRealTimers());

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const votes = () =>
  db.select().from(serverVotes).orderBy(asc(serverVotes.id)).all();
const vote = (username: string, serverId = 1) =>
  voteForServer.call(requestBy(username), serverId, username, '');
/** A vote whose retry is due now, unless told otherwise. */
const queued = (values: Partial<ServerVote> = {}) =>
  db.insert(serverVotes).values({
    serverId: 1,
    username: 'Notch',
    votifierAttempts: 1,
    votifierRetryAt: new Date(),
    votifierFailure: 'connect',
    createdAt: new Date(),
    ...values,
  });

describe('voting', () => {
  it('sends the reward right away', async () => {
    send.mockResolvedValue({ delivered: true });
    expect(await vote('Notch')).toMatchObject({
      success: true,
      delivered: true,
      queued: false,
      monthlyVotes: 1,
    });
    expect((await votes())[0]).toMatchObject({
      votifierDelivered: true,
      votifierRetryAt: null,
      votifierFailure: null,
    });
  });

  it('counts the vote and queues the reward when the server is down', async () => {
    send.mockResolvedValue(down);
    expect(await vote('Notch')).toMatchObject({
      success: true,
      delivered: false,
      queued: true,
      monthlyVotes: 1,
    });
    expect((await votes())[0]).toMatchObject({
      votifierDelivered: false,
      votifierRetryAt: new Date(start + MINUTE),
      votifierAttempts: 1,
      votifierFailure: 'connect',
    });
  });

  it('has the retry in place before it tries, in case it is cut short', async () => {
    let during: ServerVote | undefined;
    send.mockImplementation(async () => {
      during = (await votes())[0];
      return { delivered: true };
    });
    await vote('Notch');
    expect(during?.votifierRetryAt).toEqual(new Date(start + MINUTE));
  });

  it('queues nothing for a server without Votifier', async () => {
    await addServer(db, { id: 2, name: 'Plain' });
    expect(await vote('Notch', 2)).toMatchObject({
      success: true,
      delivered: false,
      queued: false,
    });
    expect((await votes())[0]).toMatchObject({
      votifierRetryAt: null,
      votifierAttempts: 0,
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('retries', () => {
  it('waits longer each time and gives up inside a day', () => {
    const waits: number[] = [];
    for (let attempts = 1; nextRetryAt(attempts, 0); attempts++)
      waits.push(nextRetryAt(attempts, 0)!.getTime());
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
    const total = waits.reduce((sum, wait) => sum + wait, 0);
    expect(total).toBeGreaterThan(20 * 60 * MINUTE);
    // The voter's address, which goes with the reward, is kept this long.
    expect(total).toBeLessThan(VOTE_COOLDOWN_MS);
  });

  it('delivers with the settings the listing has now', async () => {
    send.mockResolvedValue({ ...down, reason: 'rejected' });
    await vote('Notch');
    await db.update(servers).set({ votifierToken: 'fixed' });
    send.mockResolvedValue({ delivered: true });

    expect(await retryVoteDeliveries(db)).toBe(0); // not due yet
    later(MINUTE);
    expect(await retryVoteDeliveries(db)).toBe(1);
    const [config, sent] = send.mock.lastCall!;
    expect(config.token).toBe('fixed');
    expect(sent).toMatchObject({ username: 'Notch', timestamp: start });
    expect((await votes())[0]).toMatchObject({
      votifierDelivered: true,
      votifierRetryAt: null,
      votifierFailure: null,
    });

    later(24 * 60 * MINUTE);
    expect(await retryVoteDeliveries(db)).toBe(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('gives up in the end, and says so', async () => {
    send.mockResolvedValue(down);
    await vote('Notch');
    for (let i = 0; i < 20; i++) {
      later(12 * 60 * MINUTE);
      await retryVoteDeliveries(db);
    }
    expect((await votes())[0]).toMatchObject({
      votifierDelivered: false,
      votifierRetryAt: null,
      votifierFailure: 'connect',
    });
    expect(send).toHaveBeenCalledTimes(8);
  });

  it('never sends a vote twice when two runs overlap', async () => {
    await queued();
    await queued({ username: 'jeb_' });
    send.mockResolvedValue({ delivered: true });
    const delivered = await Promise.all([
      retryVoteDeliveries(db),
      retryVoteDeliveries(db),
    ]);
    expect(delivered[0] + delivered[1]).toBe(2);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('tries a server that is down once per run, and others regardless', async () => {
    await addServer(db, {
      id: 2,
      name: 'Up',
      votifierHost: 'up.example.com',
      votifierToken: 'token',
    });
    for (const username of ['a', 'b', 'c']) await queued({ username });
    await queued({ serverId: 2 });
    send.mockImplementation(({ host }) =>
      Promise.resolve(host === 'up.example.com' ? { delivered: true } : down)
    );
    expect(await retryVoteDeliveries(db)).toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
    const waiting = (await votes()).filter((v) => v.serverId === 1);
    expect(waiting.map((v) => v.votifierRetryAt)).toEqual(
      Array(3).fill(new Date(start + 5 * MINUTE))
    );
  });

  it('drops the queue when the owner turns Votifier off', async () => {
    await queued();
    await db.update(servers).set({ votifierHost: null });
    expect(await retryVoteDeliveries(db)).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect((await votes())[0]).toMatchObject({
      votifierRetryAt: null,
      votifierFailure: null,
    });
  });
});

describe('what owners see', () => {
  it('counts recent rewards by how they went', async () => {
    const delivered = {
      votifierDelivered: true,
      votifierRetryAt: null,
      votifierFailure: null,
    };
    await queued(delivered);
    await queued({ votifierRetryAt: new Date(start + MINUTE) });
    await queued({
      votifierRetryAt: null,
      votifierFailure: 'rejected',
      createdAt: new Date(start - MINUTE),
    });
    // From before Votifier was set up: never owed a reward.
    await queued({ votifierRetryAt: null, votifierFailure: null });
    // Too long ago to matter.
    await queued({
      votifierRetryAt: null,
      createdAt: new Date(start - 8 * 24 * 60 * MINUTE),
    });
    expect(await getDeliverySummary(db, 1)).toEqual({
      delivered: 1,
      waiting: 1,
      failed: 1,
      failure: 'connect',
    });
    expect(await getMissedRewards(db, [1])).toEqual(new Map([[1, 2]]));
    expect(await getMissedRewards(db, [])).toEqual(new Map());
  });
});

describe('IP addresses', () => {
  it('are cleared once the cooldowns they are for have passed', async () => {
    const row = (age: number) => ({
      serverId: 1,
      ip: '203.0.113.1',
      createdAt: new Date(start - age),
    });
    await db.insert(serverVotes).values([
      { ...row(VOTE_COOLDOWN_MS + 1), username: 'old' },
      { ...row(VOTE_COOLDOWN_MS - 1), username: 'recent' },
    ]);
    await db.insert(serverReports).values([
      { ...row(REPORT_COOLDOWN_MS + 1), reason: 'old' },
      { ...row(REPORT_COOLDOWN_MS - 1), reason: 'recent' },
    ]);
    await clearOldIps(db);
    expect((await votes()).map((v) => [v.username, v.ip])).toEqual([
      ['old', null],
      ['recent', '203.0.113.1'],
    ]);
    const reports = await db.select().from(serverReports).all();
    expect(reports.map((r) => r.ip)).toEqual([null, '203.0.113.1']);
  });

  it('still stop a second vote from the same address within the day', async () => {
    await vote('Notch');
    later(VOTE_COOLDOWN_MS - MINUTE);
    await clearOldIps(db);
    const again = () =>
      voteForServer.call(requestBy('Notch'), 1, 'other_name', '');
    expect(await again()).toMatchObject({ success: false });
    later(2 * MINUTE);
    await clearOldIps(db);
    expect(await again()).toMatchObject({ success: true });
    expect(
      (await db.select().from(serverVotes).where(eq(serverVotes.id, 1)).get())
        ?.ip
    ).toBeNull();
  });
});
