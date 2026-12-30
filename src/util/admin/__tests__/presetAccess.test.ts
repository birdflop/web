import type { RequestEventBase } from '@qwik.dev/router';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import * as database from '~/util/db';
import {
  backfillColorVectors,
  backfillPresetSaves,
  loadAllPresets,
  runMigratePresets,
} from '..';

const origin = 'https://example.com';
function event(user?: string, method = 'POST', from = origin) {
  const url = new URL('/admin', origin);
  return {
    url,
    request: new Request(url, { method, headers: { origin: from } }),
    headers: new Headers(),
    cookie: {},
    sharedMap: new Map([
      ['session', user ? { user: { id: user } } : undefined],
    ]),
    env: {
      get: (key: string) => (key === 'ADMINS' ? 'alice, bob' : undefined),
    },
  } as unknown as RequestEventBase;
}

describe('preset maintenance', () => {
  const sqlite = new Database(':memory:');
  const local = drizzle(sqlite);
  migrate(local, { migrationsFolder: 'drizzle/migrations' });
  const getDB = vi
    .spyOn(database, 'getDB')
    .mockReturnValue(local as unknown as database.AppDatabase);

  beforeEach(() => {
    getDB.mockClear();
  });
  afterAll(() => {
    getDB.mockRestore();
    sqlite.close();
  });

  type MaintenanceAction = (
    this: RequestEventBase
  ) => Promise<{ success: boolean }>;
  const actions: Record<string, MaintenanceAction> = {
    backfillColorVectors,
    backfillPresetSaves,
    loadAllPresets,
    runMigratePresets,
  };
  for (const [name, action] of Object.entries(actions)) {
    it(`guards ${name} before accessing the database`, async () => {
      for (const request of [
        event(),
        event('user'),
        event('bob', 'GET'),
        event('alice', 'POST', 'https://other.example'),
      ]) {
        expect(await action.call(request)).toMatchObject({
          success: false,
          error: 'Unauthorized',
        });
      }
      expect(getDB).not.toHaveBeenCalled();
    });

    it(`allows an admin to run ${name} from the app`, async () => {
      expect(await action.call(event('bob'))).toMatchObject({ success: true });
      expect(getDB).toHaveBeenCalledOnce();
    });
  }
});
