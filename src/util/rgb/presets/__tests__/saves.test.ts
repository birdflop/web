import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { type AppDatabase, presets, savedPresets, users } from '~/util/db';
import { setPresetSaved } from '../saves';

describe('preset saves', () => {
  let sqlite: Database.Database;
  let db: AppDatabase;

  beforeEach(async () => {
    sqlite = new Database(':memory:');
    const local = drizzle(sqlite);
    migrate(local, { migrationsFolder: 'drizzle/migrations' });
    // Execute the statements together as D1 does, including rollback on error.
    db = Object.assign(local, {
      batch: sqlite.transaction(
        (queries: { toSQL(): { sql: string; params: unknown[] } }[]) =>
          queries.map((query) => {
            const { sql, params } = query.toSQL();
            const stmt = sqlite.prepare(sql);
            return stmt.reader ? stmt.all(...params) : stmt.run(...params);
          })
      ),
    }) as unknown as AppDatabase;
    await db.insert(users).values([{ id: 'alice' }, { id: 'bob' }]);
    await db.insert(presets).values([
      { id: 1, name: 'One', author: 'A', preset: { text: 'one' } },
      { id: 2, name: 'Two', author: 'B', preset: { text: 'two' } },
    ]);
  });
  afterEach(() => {
    sqlite.close();
  });

  const count = async (id = 1) =>
    (await db.select().from(presets).where(eq(presets.id, id)).get())?.saves;

  it('returns the same count when a save or removal is retried', async () => {
    expect(await setPresetSaved(db, 'alice', 1, true)).toBe(1);
    expect(await setPresetSaved(db, 'alice', 1, true)).toBe(1);
    expect(await count()).toBe(1);
    expect(await db.select().from(savedPresets)).toHaveLength(1);

    expect(await setPresetSaved(db, 'alice', 1, false)).toBe(0);
    expect(await setPresetSaved(db, 'alice', 1, false)).toBe(0);
    expect(await count()).toBe(0);
    expect(await db.select().from(savedPresets)).toHaveLength(0);
  });

  it('scopes each change to the user and preset together', async () => {
    await setPresetSaved(db, 'alice', 1, true);
    await setPresetSaved(db, 'bob', 2, true);
    expect(await setPresetSaved(db, 'bob', 1, false)).toBe(1);
    expect(await setPresetSaved(db, 'bob', 1, true)).toBe(2);
    expect(await setPresetSaved(db, 'alice', 1, false)).toBe(1);
    expect(await count(2)).toBe(1);
    expect(
      await db.select().from(savedPresets).orderBy(savedPresets.presetId)
    ).toMatchObject([
      { userId: 'bob', presetId: 1 },
      { userId: 'bob', presetId: 2 },
    ]);
  });

  it('cannot make a stale zero count negative', async () => {
    await db.insert(savedPresets).values({ userId: 'alice', presetId: 1 });
    expect(await setPresetSaved(db, 'alice', 1, false)).toBe(0);
    expect(await count()).toBe(0);
  });

  it('rolls back the count if the membership cannot be recorded', async () => {
    await expect(setPresetSaved(db, 'missing', 1, true)).rejects.toThrow();
    expect(await count()).toBe(0);
    expect(await db.select().from(savedPresets)).toHaveLength(0);
  });
});
