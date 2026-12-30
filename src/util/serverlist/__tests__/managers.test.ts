import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import * as database from '~/util/db';
import { serverInvites, serverManagers, servers, type Server } from '~/util/db';
import {
  claimServer,
  deleteServer,
  testVote,
  updateServer,
  updateServerListData,
} from '../actions';
import { getServerRole } from '../access';
import { detectBirdflopHosted } from '../birdflop';
import { hasClaimProof } from '../claim';
import { INVITE_TTL_MS, LIMITS } from '../constants';
import {
  acceptServerInvite,
  createServerInvite,
  getServerTeam,
  removeServerManager,
  revokeServerInvite,
  transferServer,
} from '../managers';
import { sendVotifierV2 } from '../votifier';
import { addServer, addUsers, createTestDb, requestBy } from './helpers';

vi.mock('../claim', async (original) => ({
  ...(await original<typeof import('../claim')>()),
  hasClaimProof: vi.fn(),
}));
vi.mock('../votifier', () => ({ sendVotifierV2: vi.fn() }));
// Looks up DNS and the hosting panel while a listing is being saved.
vi.mock('../birdflop', async (original) => ({
  ...(await original<typeof import('../birdflop')>()),
  detectBirdflopHosted: vi.fn(() => Promise.resolve(null)),
}));

let db: database.AppDatabase;
let server: Server;

beforeEach(async () => {
  vi.clearAllMocks();
  db = createTestDb();
  vi.spyOn(database, 'getDB').mockReturnValue(db);
  await addUsers(db, 'owner', 'manager', 'stranger', 'admin');
  server = await addServer(db, {
    ownerId: 'owner',
    votifierHost: 'votes.example.com',
    votifierToken: 'secret',
  });
  await db
    .insert(serverManagers)
    .values({ serverId: server.id, userId: 'manager', createdAt: new Date() });
});

const stored = async () =>
  (await db.select().from(servers).where(eq(servers.id, server.id)).get())!;
const managerIds = async () =>
  (await getServerTeam(db, server.id)).managers.map(({ id }) => id);
const newInvite = async (by = 'owner') => {
  const result = await createServerInvite.call(requestBy(by), server.id);
  if (!result.success) throw new Error(result.error);
  return { id: result.invite.id, token: result.url.split('/').at(-2)! };
};

describe('roles', () => {
  it('tells owners, admins, managers and everyone else apart', async () => {
    const roleOf = (user?: string) =>
      getServerRole(db, requestBy(user), server);
    expect(await roleOf('owner')).toBe('owner');
    expect(await roleOf('admin')).toBe('admin');
    expect(await roleOf('manager')).toBe('manager');
    expect(await roleOf('stranger')).toBeNull();
    expect(await roleOf()).toBeNull();
  });

  const attempt = async (user: string | undefined, name: string) => {
    const by = requestBy(user);
    const { id } = server;
    const actions: Record<string, () => Promise<{ success: boolean }>> = {
      edit: () => updateServer.call(by, id, { shortDescription: 'New' }),
      plugins: () => updateServerListData.call(by, id, { software: 'purpur' }),
      invite: () => createServerInvite.call(by, id),
      revoke: () => revokeServerInvite.call(by, id, 1),
      removeOther: () => removeServerManager.call(by, id, 'someone-else'),
      transfer: () => transferServer.call(by, id, 'manager'),
      delete: () => deleteServer.call(by, id),
    };
    return (await actions[name]()).success;
  };

  for (const name of ['edit', 'plugins'])
    it(`lets a manager ${name}, and strangers not`, async () => {
      expect(await attempt(undefined, name)).toBe(false);
      expect(await attempt('stranger', name)).toBe(false);
      for (const user of ['manager', 'owner', 'admin'])
        expect(await attempt(user, name), user).toBe(true);
    });

  for (const name of ['invite', 'revoke', 'removeOther', 'transfer', 'delete'])
    it(`keeps ${name} to the owner`, async () => {
      expect(await attempt(undefined, name)).toBe(false);
      expect(await attempt('stranger', name)).toBe(false);
      expect(await attempt('manager', name)).toBe(false);
      expect(await attempt('owner', name)).toBe(true);
    });

  it('refuses listings that do not exist and ids that are not numbers', async () => {
    for (const id of [999, NaN, '1' as unknown as number])
      expect(await updateServer.call(requestBy('owner'), id, {})).toMatchObject(
        { success: false }
      );
  });
});

describe('editing together', () => {
  it('saves only the fields someone changed', async () => {
    await updateServer.call(requestBy('owner'), server.id, {
      description: 'From the owner',
    });
    await updateServer.call(requestBy('manager'), server.id, {
      shortDescription: 'From a manager',
    });
    expect(await stored()).toMatchObject({
      description: 'From the owner',
      shortDescription: 'From a manager',
      votifierHost: 'votes.example.com',
      votifierToken: 'secret',
    });
  });

  it('keeps a save that lands while another is still being checked', async () => {
    vi.mocked(detectBirdflopHosted).mockImplementationOnce(async () => {
      await updateServer.call(requestBy('manager'), server.id, {
        shortDescription: 'Saved in between',
      });
      return null;
    });
    await updateServer.call(requestBy('owner'), server.id, {
      description: 'Took a moment',
    });
    expect(await stored()).toMatchObject({
      description: 'Took a moment',
      shortDescription: 'Saved in between',
    });
  });

  it('still clears what an edit makes meaningless', async () => {
    await updateServer.call(requestBy('owner'), server.id, {
      edition: 'bedrock',
      bedrockHost: 'pe.example.com',
    });
    expect(await stored()).toMatchObject({
      edition: 'bedrock',
      javaHost: null,
      bedrockHost: 'pe.example.com',
    });
  });

  it('lets a manager replace the saved token, and test with it unseen', async () => {
    vi.mocked(sendVotifierV2).mockResolvedValue({ delivered: true });
    await testVote.call(requestBy('manager'), {
      serverId: server.id,
      votifierHost: 'votes.example.com',
      votifierToken: '',
    });
    expect(vi.mocked(sendVotifierV2).mock.calls[0][0].token).toBe('secret');

    await updateServer.call(requestBy('manager'), server.id, {
      votifierToken: 'replaced',
    });
    expect((await stored()).votifierToken).toBe('replaced');
  });

  it('never tests with the saved token for someone else', async () => {
    const result = await testVote.call(requestBy('stranger'), {
      serverId: server.id,
      votifierHost: 'evil.example.com',
    });
    expect(result.success).toBe(false);
    expect(sendVotifierV2).not.toHaveBeenCalled();
  });
});

describe('invites', () => {
  it('works once', async () => {
    const { token } = await newInvite();
    await addUsers(db, 'second');
    expect(await acceptServerInvite.call(requestBy('stranger'), token)).toEqual(
      { success: true, slug: 'oakhaven' }
    );
    expect(await managerIds()).toEqual(['manager', 'stranger']);
    expect(
      await acceptServerInvite.call(requestBy('second'), token)
    ).toMatchObject({ success: false });
    expect(await managerIds()).toEqual(['manager', 'stranger']);
  });

  it('lets in only the first of two people who accept at the same moment', async () => {
    const { token } = await newInvite();
    await addUsers(db, 'second');
    // Someone else gets in just after this one's link was found to be valid.
    const count = db.$count.bind(db);
    vi.spyOn(db, '$count').mockImplementationOnce(((
      ...args: Parameters<typeof count>
    ) =>
      acceptServerInvite.call(requestBy('second'), token).then((result) => {
        expect(result).toMatchObject({ success: true });
        return count(...args);
      })) as unknown as typeof count);
    expect(
      await acceptServerInvite.call(requestBy('stranger'), token)
    ).toMatchObject({ success: false });
    expect(await managerIds()).toEqual(['manager', 'second']);
  });

  it('needs a login, and is not spent without one', async () => {
    const { token } = await newInvite();
    expect(await acceptServerInvite.call(requestBy(), token)).toMatchObject({
      success: false,
    });
    expect(
      await acceptServerInvite.call(requestBy('stranger'), token)
    ).toMatchObject({ success: true });
  });

  it('is not spent by someone who already manages the listing', async () => {
    const { token } = await newInvite();
    for (const user of ['owner', 'manager'])
      expect(
        await acceptServerInvite.call(requestBy(user), token)
      ).toMatchObject({ success: false });
    expect((await getServerTeam(db, server.id)).invites).toHaveLength(1);
  });

  it('stops working once revoked or expired', async () => {
    const revoked = await newInvite();
    await revokeServerInvite.call(requestBy('owner'), server.id, revoked.id);
    const expired = await newInvite();
    await db
      .update(serverInvites)
      .set({ expiresAt: new Date(Date.now() - 1) })
      .where(eq(serverInvites.id, expired.id));
    for (const { token } of [revoked, expired])
      expect(
        await acceptServerInvite.call(requestBy('stranger'), token)
      ).toMatchObject({ success: false });
    expect(await getServerTeam(db, server.id)).toMatchObject({ invites: [] });
  });

  it('cannot be revoked through another listing', async () => {
    const { id } = await newInvite();
    const other = await addServer(db, { name: 'Other', ownerId: 'stranger' });
    await revokeServerInvite.call(requestBy('stranger'), other.id, id);
    expect((await getServerTeam(db, server.id)).invites).toHaveLength(1);
  });

  it('stores no usable token', async () => {
    const { token } = await newInvite();
    const rows = await db.select().from(serverInvites).all();
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(await getServerTeam(db, server.id))).not.toContain(
      rows[0].tokenHash
    );
    expect(rows[0].expiresAt.getTime() - rows[0].createdAt.getTime()).toBe(
      INVITE_TTL_MS
    );
    for (const bad of [rows[0].tokenHash, '', 'x', null, { token }])
      expect(
        await acceptServerInvite.call(requestBy('stranger'), bad as string)
      ).toMatchObject({ success: false });
  });

  it('limits open invites and managers', async () => {
    for (let i = 0; i < LIMITS.maxInvites - 1; i++) await newInvite();
    const { token } = await newInvite();
    expect(
      await createServerInvite.call(requestBy('owner'), server.id)
    ).toMatchObject({ success: false });

    const extra = Array.from(
      { length: LIMITS.maxManagers - 1 },
      (_, i) => `extra${i}`
    );
    await addUsers(db, ...extra);
    await db.insert(serverManagers).values(
      extra.map((userId) => ({
        serverId: server.id,
        userId,
        createdAt: new Date(),
      }))
    );
    expect(
      await acceptServerInvite.call(requestBy('stranger'), token)
    ).toMatchObject({ success: false });
    // Still there for when the owner makes room.
    await removeServerManager.call(requestBy('owner'), server.id, 'extra0');
    expect(
      await acceptServerInvite.call(requestBy('stranger'), token)
    ).toMatchObject({ success: true });
  });
});

describe('removing managers', () => {
  it('lets the owner remove them, and them leave', async () => {
    await removeServerManager.call(requestBy('owner'), server.id, 'manager');
    expect(await managerIds()).toEqual([]);

    const { token } = await newInvite();
    await acceptServerInvite.call(requestBy('stranger'), token);
    expect(
      await removeServerManager.call(
        requestBy('stranger'),
        server.id,
        'stranger'
      )
    ).toEqual({ success: true });
    expect(await managerIds()).toEqual([]);
    expect(
      await updateServer.call(requestBy('stranger'), server.id, {})
    ).toMatchObject({ success: false });
  });
});

describe('transfers', () => {
  it('swaps the owner and the manager', async () => {
    expect(
      await transferServer.call(requestBy('owner'), server.id, 'manager')
    ).toEqual({ success: true });
    expect((await stored()).ownerId).toBe('manager');
    expect((await stored()).votifierToken).toBe('secret');
    expect(await managerIds()).toEqual(['owner']);
    expect(
      await deleteServer.call(requestBy('owner'), server.id)
    ).toMatchObject({ success: false });
  });

  it('can be sent twice without breaking anything', async () => {
    const send = () =>
      transferServer.call(requestBy('admin'), server.id, 'manager');
    expect(await send()).toEqual({ success: true });
    expect(await send()).toMatchObject({ success: false });
    expect((await stored()).ownerId).toBe('manager');
    expect(await managerIds()).toEqual(['owner']);
  });

  it('only goes to a manager with room for another listing', async () => {
    expect(
      await transferServer.call(requestBy('owner'), server.id, 'stranger')
    ).toMatchObject({ success: false });
    for (let i = 0; i < LIMITS.maxServersPerOwner; i++)
      await addServer(db, { name: `Other ${i}`, ownerId: 'manager' });
    expect(
      await transferServer.call(requestBy('owner'), server.id, 'manager')
    ).toMatchObject({ success: false });
    expect((await stored()).ownerId).toBe('owner');
  });

  it('forgets the last owner’s Votifier settings on an unowned listing', async () => {
    await db.update(servers).set({ ownerId: null });
    await transferServer.call(requestBy('admin'), server.id, 'manager');
    expect(await stored()).toMatchObject({
      ownerId: 'manager',
      votifierHost: null,
      votifierToken: null,
    });
    expect(await managerIds()).toEqual([]);
  });
});

describe('claiming', () => {
  it('removes everyone the last owner let in', async () => {
    await newInvite();
    await db.update(servers).set({ ownerId: null });
    vi.mocked(hasClaimProof).mockResolvedValue(true);
    expect(await claimServer.call(requestBy('stranger'), server.id)).toEqual({
      success: true,
      slug: 'oakhaven',
    });
    expect(await stored()).toMatchObject({
      ownerId: 'stranger',
      votifierToken: null,
    });
    expect(await getServerTeam(db, server.id)).toEqual({
      managers: [],
      invites: [],
    });
  });
});
