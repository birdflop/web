import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

describe('Discord identities', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec(
      readFileSync('drizzle/migrations/0000_broad_puff_adder.sql', 'utf8')
    );
    db.exec(`
      INSERT INTO user (id, username, email, privatePresets)
        VALUES ('original', 'reused', 'old@example.test', '[{"name":"private"}]');
      INSERT INTO account (userId, type, provider, providerAccountId)
        VALUES ('original', 'oauth', 'discord', '100000000000000001');
    `);
    db.exec(
      readFileSync('drizzle/migrations/0022_discord_usernames.sql', 'utf8')
    );
  });

  afterEach(() => db.close());

  it('lets a new Discord ID reuse a name without inheriting the previous profile', () => {
    db.exec(`
      INSERT INTO user (id, username, email) VALUES ('new', 'reused', 'new@example.test');
      INSERT INTO account (userId, type, provider, providerAccountId)
        VALUES ('new', 'oauth', 'discord', '100000000000000002');
    `);
    expect(
      db
        .prepare(`
      SELECT userId, privatePresets FROM account JOIN user ON user.id = account.userId
      WHERE provider = 'discord' ORDER BY providerAccountId
    `)
        .all()
    ).toEqual([
      { userId: 'original', privatePresets: '[{"name":"private"}]' },
      { userId: 'new', privatePresets: null },
    ]);
  });

  it('preserves unique emails and provider IDs', () => {
    expect(() =>
      db.exec(
        "INSERT INTO user (id, email) VALUES ('other', 'old@example.test')"
      )
    ).toThrow(/UNIQUE/);
    expect(() => db.exec('INSERT INTO account SELECT * FROM account')).toThrow(
      /UNIQUE/
    );
  });
});
