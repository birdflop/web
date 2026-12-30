import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  type AppDatabase,
  initializeDbIfNeeded,
  presets,
  users,
} from '~/util/db';
import { eq } from 'drizzle-orm';
import { getPresetProfile, presetWithAuthor } from '../authors';
import { checkPresetSimilarity, presetToVector } from '../vectorize';

describe('public preset authors', () => {
  const sqlite = new Database(':memory:');
  const local = drizzle(sqlite);
  const db = local as unknown as AppDatabase;
  const author = { id: 'alice', name: 'Alice', image: 'avatar.png' };
  const preset = { colors: [{ hex: '#336699', pos: 0 }] };

  beforeAll(async () => {
    migrate(local, { migrationsFolder: 'drizzle/migrations' });
    await initializeDbIfNeeded(() => Promise.resolve(db));
    await db.insert(users).values({
      ...author,
      username: 'private-handle',
      email: 'private@example.com',
      privatePresets: [{ text: 'unpublished' }],
    });
    await db.insert(presets).values([
      {
        name: 'Ocean',
        author: 'A',
        userId: author.id,
        preset,
        colorVector: presetToVector(preset),
      },
      { name: 'Legacy', author: 'Legacy Author', preset: { text: 'legacy' } },
    ]);
  });

  afterAll(() => {
    sqlite.close();
  });

  it('returns only public profile fields, including on each preset', async () => {
    const { userInfo, userPresets, errors } = await getPresetProfile(
      db,
      author.id
    );
    expect(errors).toEqual([]);
    expect(userInfo).toEqual(author);
    expect(userPresets.map((p) => p.user)).toEqual([author]);
  });

  it('keeps the fallback author for presets without an account', async () => {
    const rows = await db
      .select(presetWithAuthor)
      .from(presets)
      .leftJoin(users, eq(users.id, presets.userId))
      .orderBy(presets.id);
    expect(rows.map((row) => row.user)).toEqual([author, null]);
    expect(rows[1].presets.author).toBe('Legacy Author');
  });

  it('limits similar preset authors to public fields', async () => {
    const { similarPresets } = await checkPresetSimilarity(preset);
    expect(similarPresets).toHaveLength(1);
    expect(similarPresets[0].user).toEqual(author);
  });
});
