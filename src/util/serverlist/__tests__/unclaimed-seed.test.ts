import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { servers } from '~/util/db';
import { slugify, validateServerInput } from '../validation';

const seed = readFileSync('drizzle/seeds/unclaimed-servers.sql', 'utf8');

describe('unclaimed servers seed', () => {
  let sqlite: InstanceType<typeof Database>;
  let db: ReturnType<typeof drizzle>;

  beforeEach(() => {
    sqlite = new Database(':memory:');
    db = drizzle(sqlite);
    migrate(db, { migrationsFolder: 'drizzle/migrations' });
  });

  it('adds only listings the submit form would accept, all unowned', () => {
    sqlite.exec(seed);
    const rows = db.select().from(servers).all();
    expect(rows.length).toBeGreaterThan(850);
    for (const row of rows) {
      const { errors } = validateServerInput({
        ...row,
        rgbPreset: undefined,
      } as unknown as Parameters<typeof validateServerInput>[0]);
      expect(errors, row.name).toEqual([]);
      expect(row.slug, row.name).toBe(slugify(row.slug));
      expect(row.ownerId).toBeNull();
      expect(row.createdAt.getTime()).toBeGreaterThan(Date.UTC(2026, 0));
    }
  });

  it('skips servers that are already listed, and is safe to repeat', () => {
    db.insert(servers)
      .values({
        name: 'Someone else',
        slug: 'someone-else',
        description: 'd',
        javaHost: 'Play.EarthMC.net',
      })
      .run();
    sqlite.exec(seed);
    const count = db.select().from(servers).all().length;
    expect(
      db
        .select()
        .from(servers)
        .all()
        .filter((s) => s.slug === 'earthmc')
    ).toEqual([]);
    sqlite.exec(seed);
    expect(db.select().from(servers).all()).toHaveLength(count);
  });
});
