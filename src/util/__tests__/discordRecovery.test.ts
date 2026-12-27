import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { drizzle } from 'drizzle-orm/d1';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import { getPlatformProxy } from 'wrangler';
import { checkDiscordSignIn, reviewRecovery } from '../auth/recovery';
import { registrationOnly } from '../auth/account';
import {
  accounts,
  discordRecoveries,
  sessions,
  users,
  verificationTokens,
  type AppDatabase,
} from '../db';

const original = '100000000000000001';
const replacement = '100000000000000002';
const admins = ['reviewer'];
const identity = {
  id: replacement,
  email: 'Owner@example.test',
  verified: true,
};
const page = '/account-recovery/';
let db: AppDatabase & { $client: D1Database };
let dispose: () => Promise<void>;
const dir = mkdtempSync(join(tmpdir(), 'birdflop-auth-'));

beforeAll(async () => {
  const configPath = join(dir, 'wrangler.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      name: 'recovery-test',
      compatibility_date: '2026-09-12',
      d1_databases: [
        {
          binding: 'DB',
          database_name: 'local-test',
          database_id: 'local-test',
        },
      ],
    })
  );
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath,
    persist: false,
    remoteBindings: false,
    envFiles: [],
  });
  dispose = proxy.dispose;
  const client = proxy.env.DB;
  db = drizzle(client);
  for (const file of [
    '0000_broad_puff_adder',
    '0022_discord_usernames',
    '0023_discord_recovery',
  ]) {
    const sql = readFileSync('drizzle/migrations/' + file + '.sql', 'utf8');
    for (const statement of sql.split('--> statement-breakpoint')) {
      if (statement.trim()) await client.prepare(statement).run();
    }
  }
  await client.prepare('ALTER TABLE user ADD settings text').run();
  await client.prepare('ALTER TABLE user ADD plugins text').run();
}, 20000);

afterAll(async () => {
  await dispose?.();
  rmSync(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await db.delete(users);
  await db.insert(users).values({
    id: 'owner',
    email: 'owner@example.test',
    username: 'reused',
    privatePresets: [],
  });
  await db.insert(accounts).values({
    userId: 'owner',
    provider: 'discord',
    type: 'oauth',
    providerAccountId: original,
    access_token: 'fixture',
  });
  await db.insert(sessions).values({
    userId: 'owner',
    sessionToken: 'fixture',
    expires: new Date(Date.now() + 60000),
  });
});

async function requestReview() {
  expect(await checkDiscordSignIn(db, identity, admins)).toBe(page);
  const [request] = await db.select().from(discordRecoveries);
  return request;
}

async function approve() {
  const request = await requestReview();
  expect(
    await reviewRecovery(db, admins, 'reviewer', request.requestId, 'approve')
  ).toBe(true);
  return request;
}

describe('Discord recovery', () => {
  it('accepts an already linked ID regardless of email, and allows new registrations', async () => {
    expect(
      await checkDiscordSignIn(
        db,
        { id: original, email: 'other@example.test' },
        admins
      )
    ).toBe(true);
    expect(
      await checkDiscordSignIn(
        db,
        { ...identity, email: 'new@example.test' },
        admins
      )
    ).toBe(true);
    expect(await db.select().from(discordRecoveries)).toEqual([]);
  });

  it('never queues unverified addresses or admin accounts', async () => {
    expect(
      await checkDiscordSignIn(db, { ...identity, verified: false }, admins)
    ).toBe(page + '?verify=1');
    expect(await checkDiscordSignIn(db, identity, ['owner'])).toBe(page);
    expect(await db.select().from(discordRecoveries)).toEqual([]);
  });

  it('requires staff approval and another verified login with the exact new ID', async () => {
    await db.$client
      .prepare('UPDATE user SET privatePresets = ? WHERE id = ?')
      .bind('[{"name":"private"}]', 'owner')
      .run();
    const pending = await requestReview();
    expect(
      await reviewRecovery(db, admins, 'stranger', pending.requestId, 'approve')
    ).toBe(false);
    expect((await requestReview()).requestId).toBe(pending.requestId);
    await approve();
    expect(
      await checkDiscordSignIn(db, { ...identity, id: 'different' }, admins)
    ).toBe(page);
    expect(
      await checkDiscordSignIn(db, { ...identity, verified: false }, admins)
    ).toBe(page + '?verify=1');
    expect(await checkDiscordSignIn(db, identity, ['other-admin'])).toBe(page);
    expect(await db.select().from(sessions)).toHaveLength(1);
    expect(await db.select().from(accounts)).toMatchObject([
      { providerAccountId: original },
    ]);

    expect(await checkDiscordSignIn(db, identity, admins)).toBe(true);
    expect(await db.select().from(accounts)).toMatchObject([
      { userId: 'owner', providerAccountId: replacement, access_token: null },
    ]);
    expect(await db.select().from(users)).toMatchObject([
      { id: 'owner', privatePresets: [{ name: 'private' }] },
    ]);
    expect(await db.select().from(sessions)).toEqual([]);
    expect(await db.select().from(discordRecoveries)).toEqual([]);
    expect(
      await reviewRecovery(db, admins, 'reviewer', pending.requestId, 'approve')
    ).toBe(false);
  });

  it('does not accept stale, revoked or expired approvals', async () => {
    const request = await approve();
    expect(
      await reviewRecovery(db, admins, 'reviewer', request.requestId, 'deny')
    ).toBe(true);
    const fresh = await approve();
    expect(fresh.requestId).not.toBe(request.requestId);
    await db.update(discordRecoveries).set({ expires: 0 });
    expect((await requestReview()).approvedBy).toBeNull();
    await approve();
    await db.update(accounts).set({ providerAccountId: 'changed' });
    expect(await checkDiscordSignIn(db, identity, admins)).toBe(page);
    expect(await db.select().from(sessions)).toHaveLength(1);
  });

  it('rolls back session removal if the account change fails', async () => {
    await approve();
    await db.$client
      .prepare(
        "CREATE TRIGGER fail_relink BEFORE UPDATE ON account BEGIN SELECT RAISE(ABORT, 'fixture'); END"
      )
      .run();
    try {
      await expect(checkDiscordSignIn(db, identity, admins)).rejects.toThrow();
      expect(await db.select().from(sessions)).toHaveLength(1);
      expect(await db.select().from(accounts)).toMatchObject([
        { providerAccountId: original },
      ]);
      expect(await db.select().from(discordRecoveries)).toHaveLength(1);
    } finally {
      await db.$client.prepare('DROP TRIGGER fail_relink').run();
    }
  });

  it('allows a single Discord link for a newly registered profile', async () => {
    const adapter = registrationOnly(
      DrizzleAdapter(db, {
        usersTable: users,
        accountsTable: accounts,
        sessionsTable: sessions,
        verificationTokensTable: verificationTokens,
      })
    );
    const user = await adapter.createUser!({
      id: 'new',
      email: 'new@example.test',
      emailVerified: null,
    });
    const account = {
      userId: user.id,
      provider: 'discord',
      providerAccountId: replacement,
      type: 'oauth' as const,
    };
    await adapter.linkAccount!(account);
    expect((await adapter.getUserByAccount!(account))?.id).toBe(user.id);
    await expect(
      adapter.linkAccount!({ ...account, providerAccountId: 'different' })
    ).rejects.toThrow();
  });

  it('does not let an existing session add another Discord identity', async () => {
    const linkAccount = vi.fn();
    const adapter = registrationOnly({ linkAccount });
    await expect(
      adapter.linkAccount!({
        userId: 'owner',
        provider: 'discord',
        providerAccountId: replacement,
        type: 'oauth',
      })
    ).rejects.toThrow();
    expect(linkAccount).not.toHaveBeenCalled();
  });
});
