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
import {
  countOnlineServers,
  queryServers,
  type ServerListParams,
} from '../queries';
import { validateServerInput } from '../validation';
import { supportsVersion } from '../versions';

const info = (
  minVersion: string | null,
  maxVersion: string | null,
  statusVersion: string | null = null
) => ({ minVersion, maxVersion, statusVersion });

describe('supportsVersion', () => {
  it('matches versions inside the range, not just its ends', () => {
    const range = info('1.8', '1.21');
    for (const v of ['1.8', '1.8.9', '1.20', '1.20.4', '1.21.11'])
      expect(supportsVersion(v, range), v).toBe(true);
    for (const v of ['1.7.10', '1.22', '26.1'])
      expect(supportsVersion(v, range), v).toBe(false);
  });

  it('compares numbers, across both numbering schemes', () => {
    expect(supportsVersion('1.2', info('1.20', '1.21'))).toBe(false);
    expect(supportsVersion('26.1', info('1.21', '26.2'))).toBe(true);
    expect(supportsVersion('1.21', info('1.21.4', '1.21.4'))).toBe(true);
    expect(supportsVersion('1.21.1', info('1.21.4', '1.21.4'))).toBe(false);
  });

  it('treats a missing end as open', () => {
    expect(supportsVersion('26.4', info('1.20', null))).toBe(true);
    expect(supportsVersion('1.19', info('1.20', null))).toBe(false);
    expect(supportsVersion('1.8', info(null, '1.12'))).toBe(true);
  });

  it('uses the polled version only when the owner set no range', () => {
    const proxy = 'Velocity 1.7.2-26.3';
    expect(supportsVersion('1.20', info(null, null, proxy))).toBe(true);
    expect(supportsVersion('26.4', info(null, null, proxy))).toBe(false);
    expect(supportsVersion('1.20', info('1.21', '1.21', proxy))).toBe(false);
    expect(supportsVersion('1.20', info(null, null, null))).toBe(false);
  });

  it('falls back to text for anything that is not a full version', () => {
    expect(supportsVersion('paper', info(null, null, 'Paper 1.21'))).toBe(true);
    expect(supportsVersion('1.', info('1.20', null))).toBe(true);
  });
});

describe('list filters', () => {
  let db: AppDatabase;

  beforeAll(async () => {
    const local = drizzle(new Database(':memory:'));
    migrate(local, { migrationsFolder: 'drizzle/migrations' });
    db = local as unknown as AppDatabase;
    const row = (name: string) => ({ name, slug: name, description: name });
    await db.insert(servers).values([
      {
        ...row('eu'),
        region: 'eu',
        languages: ['de', 'en'],
        minVersion: '1.8',
        maxVersion: '1.21',
      },
      { ...row('na'), region: 'na', languages: ['en'], cracked: true },
      { ...row('bare') },
      { ...row('smp'), whitelisted: true },
    ]);
    await db.insert(serverStatus).values({
      serverId: 2,
      online: true,
      version: 'Paper 1.20.4',
      edition: 'java',
      host: 'example.com',
      checkedAt: new Date(),
    });
    await db.insert(serverVotes).values([
      { serverId: 1, username: 'a', createdAt: new Date() },
      { serverId: 2, username: 'b', createdAt: new Date() },
    ]);
  });

  const noFilters: ServerListParams = {
    page: 1,
    perPage: 20,
    search: '',
    edition: 'all',
    tag: null,
    sort: 'votes',
    onlineOnly: false,
    version: '',
  };

  const names = async (extra: Partial<ServerListParams>) => {
    const { rows, total } = await queryServers(db, { ...noFilters, ...extra });
    expect(total).toBe(rows.length);
    return rows.map((r) => r.name).sort();
  };

  it('filters by region, language and access', async () => {
    expect(await names({})).toHaveLength(4);
    expect(await names({ region: 'eu' })).toEqual(['eu']);
    expect(await names({ language: 'en' })).toEqual(['eu', 'na']);
    expect(await names({ language: 'de' })).toEqual(['eu']);
    expect(await names({ access: 'cracked' })).toEqual(['na']);
    expect(await names({ access: 'whitelisted' })).toEqual(['smp']);
    expect(await names({ language: 'en', region: 'na' })).toEqual(['na']);
  });

  it('filters by version from the range or the polled version', async () => {
    expect(await names({ version: '1.20' })).toEqual(['eu', 'na']);
    expect(await names({ version: '1.8' })).toEqual(['eu']);
    expect(await names({ version: '26.1' })).toEqual([]);
  });

  it('applies the same filters to the online count', async () => {
    const online = (extra: Partial<ServerListParams>) =>
      countOnlineServers(db, { ...noFilters, ...extra });
    expect(await online({ version: '1.20' })).toBe(1);
    expect(await online({ version: '1.8' })).toBe(0);
    expect(await online({ version: '26.1' })).toBe(0);
    expect(await online({ region: 'eu' })).toBe(0);

    // queryServers returns the same filtered online count in one round-trip
    for (const extra of [
      {},
      { version: '1.20' },
      { version: '1.8' },
      { version: '26.1' },
      { region: 'eu' as const },
      { onlineOnly: true },
    ]) {
      const res = await queryServers(db, { ...noFilters, ...extra });
      expect(res.online).toBe(await online(extra));
    }
  });
});

describe('player detail validation', () => {
  const base = { name: 'A', description: 'B', javaHost: 'play.example.com' };

  it('defaults to unset', () => {
    expect(validateServerInput(base).data).toMatchObject({
      region: null,
      languages: [],
      cracked: false,
      whitelisted: false,
    });
  });

  it('keeps known values and rejects unknown ones', () => {
    expect(
      validateServerInput({
        ...base,
        region: 'eu',
        languages: ['de', 'de', 'en'],
        cracked: true,
      }).data
    ).toMatchObject({ region: 'eu', languages: ['de', 'en'], cracked: true });
    expect(validateServerInput({ ...base, region: 'moon' }).valid).toBe(false);
    expect(validateServerInput({ ...base, languages: ['xx'] }).valid).toBe(
      false
    );
    expect(
      validateServerInput({
        ...base,
        languages: ['en', 'de', 'fr', 'es', 'it', 'pl'],
      }).valid
    ).toBe(false);
  });
});
