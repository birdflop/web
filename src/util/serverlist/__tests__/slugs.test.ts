import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { RequestEventLoader } from '@qwik.dev/router';
import * as database from '~/util/db';
import { serverSlugs, type Server } from '~/util/db';
import { createServer, deleteServer, updateServer } from '../actions';
import { LIMITS } from '../constants';
import { findMovedSlug, movedOrMissing, uniqueSlug } from '../slugs';
import { addServer, addUsers, createTestDb, requestBy } from './helpers';

let db: database.AppDatabase;
let server: Server;

beforeEach(async () => {
  db = createTestDb();
  vi.spyOn(database, 'getDB').mockReturnValue(db);
  await addUsers(db, 'owner', 'other');
  server = await addServer(db, { name: 'Oakhaven', ownerId: 'owner' });
});

const rename = async (name: string) => {
  const result = await updateServer.call(requestBy('owner'), server.id, {
    name,
  });
  if (!result.success) throw new Error(result.errors.join());
  return result.slug;
};
const create = async (name: string) => {
  const result = await createServer.call(requestBy('other'), {
    name,
    description: 'x',
    javaHost: 'play.example.com',
  });
  return result.success ? result.slug : result.errors.join();
};

describe('renaming', () => {
  it('sends every earlier address to the current one', async () => {
    expect(await rename('Oaktown')).toBe('oaktown');
    expect(await rename('Oak City')).toBe('oak-city');
    for (const old of ['oakhaven', 'oaktown'])
      expect(await findMovedSlug(db, old)).toBe('oak-city');
    expect(await findMovedSlug(db, 'oak-city')).toBeNull();
    expect(await findMovedSlug(db, 'unknown')).toBeNull();
  });

  it('can go back to an earlier name', async () => {
    await rename('Oaktown');
    expect(await rename('Oakhaven')).toBe('oakhaven');
    expect(await findMovedSlug(db, 'oakhaven')).toBeNull();
    expect(await findMovedSlug(db, 'oaktown')).toBe('oakhaven');
  });

  it('keeps earlier addresses from being taken over', async () => {
    await rename('Oaktown');
    expect(await create('Oakhaven')).toBe('oakhaven-2');
    expect(await findMovedSlug(db, 'oakhaven')).toBe('oaktown');
  });

  it('frees them when the listing is deleted', async () => {
    await rename('Oaktown');
    await deleteServer.call(requestBy('owner'), server.id);
    expect(await create('Oakhaven')).toBe('oakhaven');
  });

  it('only reserves the latest few', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let i = 0; i <= LIMITS.maxOldSlugs; i++) {
      vi.setSystemTime(Date.now() + 1000);
      await rename(`Name ${i}`);
    }
    vi.useRealTimers();
    const kept = await db.select().from(serverSlugs).all();
    expect(kept).toHaveLength(LIMITS.maxOldSlugs);
    expect(kept.map((row) => row.slug)).not.toContain('oakhaven');
  });

  it('changes nothing for an edit that keeps the name', async () => {
    await updateServer.call(requestBy('owner'), server.id, {
      shortDescription: 'x',
    });
    expect(await db.select().from(serverSlugs).all()).toEqual([]);
  });

  it('never hands out an address the site itself uses', async () => {
    expect(await uniqueSlug(db, 'invite')).toBe('invite-2');
    expect(await uniqueSlug(db, '')).toBe('server');
  });
});

describe('old links', () => {
  const visit = async (slug: string) => {
    const headers = new Headers();
    const event = {
      params: { slug },
      headers,
      redirect: (status: number, to: string) => ({ status, to }),
      error: (status: number) => ({ status }),
    } as unknown as RequestEventLoader;
    const thrown = await movedOrMissing(event, db, 'edit/');
    return { thrown, cache: headers.get('Cache-Control') };
  };

  it('redirect without being remembered for good', async () => {
    await rename('Oaktown');
    expect(await visit('oakhaven')).toEqual({
      thrown: { status: 301, to: '/serverlist/oaktown/edit/' },
      cache: 'no-cache',
    });
    expect((await visit('unknown')).thrown).toEqual({ status: 404 });
  });
});
