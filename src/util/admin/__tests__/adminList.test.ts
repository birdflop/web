import type { RequestEventBase } from '@qwik.dev/router';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import * as database from '~/util/db';
import { listAdmins } from '../adminList';

const settings: Record<string, string> = {
  ADMINS: 'alice, gone',
  EXTRA_ADMINS: 'bob',
};

function event(user?: string) {
  return {
    headers: new Headers(),
    cookie: {},
    sharedMap: new Map([
      ['session', user ? { user: { id: user } } : undefined],
    ]),
    env: { get: (key: string) => settings[key] },
  } as unknown as RequestEventBase;
}

describe('listAdmins', () => {
  const sqlite = new Database(':memory:');
  const local = drizzle(sqlite);
  migrate(local, { migrationsFolder: 'drizzle/migrations' });
  const getDB = vi
    .spyOn(database, 'getDB')
    .mockReturnValue(local as unknown as database.AppDatabase);
  sqlite.exec(
    `INSERT INTO user (id, name, username) VALUES
      ('alice', 'Alice', 'alice1'), ('bob', 'Bob', 'bob1'), ('eve', 'Eve', 'eve1')`
  );

  const list = listAdmins as unknown as (
    this: RequestEventBase
  ) => Promise<unknown[]>;

  beforeEach(() => {
    getDB.mockClear();
  });
  afterAll(() => {
    getDB.mockRestore();
    sqlite.close();
  });

  it('tells nobody else who the admins are', async () => {
    expect(await list.call(event())).toEqual([]);
    expect(await list.call(event('eve'))).toEqual([]);
    expect(getDB).not.toHaveBeenCalled();
  });

  it('lists every configured ID, even without an account', async () => {
    const request = event('bob');
    expect(await list.call(request)).toEqual([
      { id: 'alice', name: 'Alice', username: 'alice1', setting: 'ADMINS' },
      { id: 'gone', name: null, username: null, setting: 'ADMINS' },
      { id: 'bob', name: 'Bob', username: 'bob1', setting: 'EXTRA_ADMINS' },
    ]);
    expect(request.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
