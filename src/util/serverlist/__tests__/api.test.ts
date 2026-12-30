import type { RequestEventBase } from '@qwik.dev/router';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import * as database from '~/util/db';
import { serverReports, servers, serverStatus, serverVotes } from '~/util/db';
import { onGet as getServer } from '~/routes/api/v2/servers/[id]';
import { onGet as listServers } from '~/routes/api/v2/servers';
import {
  listServerReports,
  resolveServerReports,
} from '~/util/admin/serverReports';
import { setServerSponsored } from '../actions';
import { bannerSrc } from '../api';
import { queryServers, parseServerListParams } from '../queries';
import { addServer, addUsers, createTestDb, requestBy } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
let db: database.AppDatabase;

beforeEach(async () => {
  db = createTestDb();
  vi.spyOn(database, 'getDB').mockReturnValue(db);
  await addUsers(db, 'owner');
});

/** Names on the list page for a query string, in order. */
const list = async (query = '') => {
  const { rows } = await queryServers(
    db,
    parseServerListParams(new URLSearchParams(query))
  );
  return rows.map((row) => row.name);
};

describe('search', () => {
  beforeEach(async () => {
    await addServer(db, {
      name: 'Pinecrest',
      description: 'Founded by [b]Oakhaven[/b] players',
      tags: ['Skyblock'],
      javaHost: 'mc.pinecrest.example',
    });
    await addServer(db, {
      name: 'Oakhaven',
      shortDescription: 'Cozy survival',
      javaHost: null,
      bedrockHost: 'play.oak.example',
    });
    // Would come first on votes alone.
    await db
      .insert(serverVotes)
      .values({ serverId: 1, username: 'a', createdAt: new Date() });
  });

  it('looks beyond the name', async () => {
    expect(await list('search=cozy')).toEqual(['Oakhaven']);
    expect(await list('search=founded')).toEqual(['Pinecrest']);
    expect(await list('search=skyblock')).toEqual(['Pinecrest']);
    expect(await list('search=mc.pinecrest.example')).toEqual(['Pinecrest']);
    expect(await list('search=play.oak.example:19132')).toEqual(['Oakhaven']);
    expect(await list('search=nothing')).toEqual([]);
  });

  it('puts the server someone typed the name of first', async () => {
    expect(await list()).toEqual(['Pinecrest', 'Oakhaven']);
    expect(await list('search=oakhaven')).toEqual(['Oakhaven', 'Pinecrest']);
  });

  it('takes any text literally, however long', async () => {
    expect(await list('search=%25')).toEqual([]);
    expect(await list('search=_')).toEqual([]);
    // D1 refuses LIKE patterns over 50 bytes. The local database doesn't, so
    // check that there are none.
    const queries: string[] = [];
    db = createTestDb((sql) => queries.push(sql));
    queries.length = 0;
    expect(await list(`search=${'x'.repeat(200)}`)).toEqual([]);
    expect(queries.length).toBeGreaterThan(0);
    expect(queries.join()).not.toMatch(/\blike\b/i);
  });

  it('ignores spaces around the text', async () => {
    expect(await list('search=%20oakhaven%20')).toEqual([
      'Oakhaven',
      'Pinecrest',
    ]);
  });
});

describe('sponsorship', () => {
  const online = async (serverId: number) =>
    db.insert(serverStatus).values({
      serverId,
      online: true,
      edition: 'java',
      host: 'play.example.com',
      checkedAt: new Date(),
    });

  it('ends on its date, both the pin and the label', async () => {
    const until = (ms: number) => new Date(Date.now() + ms);
    await addServer(db, { name: 'Plain' });
    await addServer(db, {
      name: 'Over',
      featured: true,
      featuredUntil: until(-1),
    });
    await addServer(db, {
      name: 'On',
      featured: true,
      featuredUntil: until(DAY),
    });
    await addServer(db, { name: 'Open-ended', featured: true });
    for (const id of [1, 2, 3, 4]) await online(id);
    await db.insert(serverVotes).values([
      { serverId: 1, username: 'a', createdAt: new Date() },
      { serverId: 1, username: 'b', createdAt: new Date() },
      { serverId: 2, username: 'a', createdAt: new Date() },
    ]);
    const { rows } = await queryServers(
      db,
      parseServerListParams(new URLSearchParams())
    );
    expect(rows.slice(2).map((r) => [r.name, r.featured])).toEqual([
      ['Plain', false],
      ['Over', false],
    ]);
    expect(rows.slice(0, 2).every((r) => r.featured)).toBe(true);
  });

  it('is only for admins to set', async () => {
    const { id } = await addServer(db, { ownerId: 'owner' });
    const row = async () => (await db.select().from(servers).get())!;
    const set = (user: string | undefined, days: number | null) =>
      setServerSponsored.call(requestBy(user), id, days);

    for (const user of [undefined, 'owner'])
      expect(await set(user, 30)).toMatchObject({ success: false });
    expect((await row()).featured).toBe(false);

    expect(await set('admin', 30)).toMatchObject({ success: true });
    expect((await row()).featured).toBe(true);
    expect((await row()).featuredUntil!.getTime()).toBeGreaterThan(
      Date.now() + 29 * DAY
    );
    await set('admin', null);
    expect(await row()).toMatchObject({ featured: true, featuredUntil: null });
    await set('admin', 0);
    expect(await row()).toMatchObject({ featured: false, featuredUntil: null });
    for (const bad of [-1, 1.5, 5000, NaN, '30' as unknown as number])
      expect(await set('admin', bad)).toMatchObject({ success: false });
  });
});

describe('reports', () => {
  it('are only for admins, and close by listing', async () => {
    await addServer(db, { name: 'A' });
    await addServer(db, { name: 'B' });
    const report = (serverId: number, reason: string, reporterId?: string) =>
      db
        .insert(serverReports)
        .values({ serverId, reason, reporterId, createdAt: new Date() });
    await report(1, 'fake', 'owner');
    await report(1, 'offensive');
    await report(2, 'dead');

    const asUser = (user?: string) => listServerReports.call(requestBy(user));
    expect(await asUser()).toEqual([]);
    expect(await asUser('owner')).toEqual([]);
    const open = await asUser('admin');
    expect(open).toHaveLength(3);
    expect(open.find((r) => r.reason === 'fake')).toMatchObject({
      reporter: 'owner',
      server: { name: 'A' },
    });

    const ids = open.map((r) => r.id);
    await report(1, 'came in later');
    expect(await resolveServerReports.call(requestBy('owner'), 1, ids)).toBe(
      false
    );
    expect(await asUser('admin')).toHaveLength(4);
    await resolveServerReports.call(requestBy('admin'), 1, ids);
    expect((await asUser('admin')).map((r) => r.reason).sort()).toEqual([
      'came in later',
      'dead',
    ]);
  });
});

describe('public API', () => {
  type Handler = typeof listServers;
  const call = async (handler: Handler, path: string, id?: string) => {
    const url = new URL(path, 'https://birdflop.com');
    const headers = new Headers();
    let status = 0;
    let body: unknown;
    const event = {
      url,
      headers,
      params: { id },
      json: (code: number, data: unknown) => {
        status = code;
        body = JSON.parse(JSON.stringify(data));
        return 'sent';
      },
    } as unknown as RequestEventBase & Parameters<Handler>[0];
    await Promise.resolve(handler(event)).catch(() => {});
    return { status, body, headers };
  };

  beforeEach(async () => {
    await addServer(db, {
      name: 'Oakhaven',
      ownerId: 'owner',
      description: '[b]Welcome[/b]',
      bannerUrl: '/serverlist/id/1/uploads/x.png',
      votifierHost: 'votes.example.com',
      votifierPort: 8192,
      votifierToken: 'secret-token',
      plugins: { hidden: { id: 'hidden', type: 'modrinth' } },
      hiddenPlugins: ['hidden'],
    });
    await addServer(db, { name: 'Pinecrest' });
    await db.insert(serverVotes).values([
      { serverId: 1, username: 'Voter', ip: '1.2.3.4', createdAt: new Date() },
      { serverId: 1, username: 'Older', createdAt: new Date(0) },
    ]);
    await db.insert(serverStatus).values({
      serverId: 1,
      online: true,
      players: 5,
      maxPlayers: 20,
      motd: '§aHello',
      icon: 'data:image/png;base64,AAAA',
      edition: 'java',
      host: 'play.example.com',
      checkedAt: new Date(),
    });
  });

  it('lists servers with the filters of the list page', async () => {
    const { status, body, headers } = await call(
      listServers,
      '/api/v2/servers?search=oak&perPage=5'
    );
    expect(status).toBe(200);
    expect(headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(body).toMatchObject({
      page: 1,
      perPage: 5,
      total: 1,
      online: 1,
      servers: [
        {
          id: 1,
          name: 'Oakhaven',
          url: 'https://birdflop.com/serverlist/id/1/',
          description: 'Welcome',
          java: { host: 'play.example.com', port: null },
          bedrock: null,
          banner: 'https://birdflop.com/serverlist/id/1/uploads/x.png',
          votes: { month: 1, total: 2 },
          status: {
            online: true,
            players: { online: 5, max: 20 },
            motd: 'Hello',
          },
        },
      ],
    });
  });

  it('looks up one server with its rank and icon', async () => {
    const { body } = await call(getServer, '/api/v2/servers/1', '1');
    expect(body).toMatchObject({
      votes: { month: 1, total: 2, rank: 1 },
      icon: 'data:image/png;base64,AAAA',
    });
    // Never checked, never voted for.
    const other = await call(getServer, '/api/v2/servers/2', '2');
    expect(other.body).toMatchObject({
      status: null,
      icon: null,
      votes: { month: 0, rank: null },
    });
  });

  it('gives a 404 for anything that is not a listing', async () => {
    for (const id of ['99', 'oakhaven', '-1', ''])
      expect((await call(getServer, '/api/v2/servers/x', id)).status).toBe(404);
  });

  it('gives away nothing private', async () => {
    const everything = JSON.stringify([
      (await call(listServers, '/api/v2/servers')).body,
      (await call(getServer, '/api/v2/servers/1', '1')).body,
    ]);
    for (const secret of [
      'secret-token',
      'votes.example.com',
      'Voter',
      '1.2.3.4',
      '"owner',
      'hidden',
      'otifier',
    ])
      expect(everything).not.toContain(secret);
  });

  it('makes banner paths into full URLs and leaves URLs alone', () => {
    expect(bannerSrc('https://i.example.com/a.png')).toBe(
      'https://i.example.com/a.png'
    );
    expect(bannerSrc(null)).toBeNull();
  });
});
