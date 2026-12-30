// Sharing a listing: one-time invite links, removing managers, and handing the
// listing over. What each role may do is decided in ./access.

import { server$ } from '@qwik.dev/router';
import { and, asc, eq, gt } from 'drizzle-orm';
import {
  getDB,
  serverInvites,
  serverManagers,
  servers,
  users,
  type AppDatabase,
} from '~/util/db';
import { fail, getServerAccess, getServerRole, sessionUserId } from './access';
import { INVITE_TTL_MS, LIMITS } from './constants';

export const LISTING_LIMIT_ERROR = `You can list at most ${LIMITS.maxServersPerOwner} servers per account.`;

export async function atListingLimit(
  db: AppDatabase,
  userId: string
): Promise<boolean> {
  const owned = await db.$count(servers, eq(servers.ownerId, userId));
  return owned >= LIMITS.maxServersPerOwner;
}

/**
 * A listing can be unowned because its owner deleted their account. Their vote
 * credentials must not pass to whoever gets it next.
 */
export const noVotifier = {
  votifierHost: null,
  votifierPort: null,
  votifierToken: null,
};

const openInvites = (serverId: number) =>
  and(
    eq(serverInvites.serverId, serverId),
    gt(serverInvites.expiresAt, new Date())
  );

const isManager = (serverId: number, userId: string) =>
  and(eq(serverManagers.serverId, serverId), eq(serverManagers.userId, userId));

/** Who manages a listing, and its open invites, for the edit page. */
export async function getServerTeam(db: AppDatabase, serverId: number) {
  const [managers, invites] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, image: users.image })
      .from(serverManagers)
      .innerJoin(users, eq(users.id, serverManagers.userId))
      .where(eq(serverManagers.serverId, serverId))
      .orderBy(asc(serverManagers.createdAt))
      .all(),
    db
      .select({ id: serverInvites.id, expiresAt: serverInvites.expiresAt })
      .from(serverInvites)
      .where(openInvites(serverId))
      .orderBy(asc(serverInvites.expiresAt))
      .all(),
  ]);
  return { managers, invites };
}
export type ServerTeam = Awaited<ReturnType<typeof getServerTeam>>;

// ---------- Invites ----------

const INVITE_GONE = 'This invite has expired or was already used.';

// 128 random bits, as hex.
const TOKEN_RE = /^[0-9a-f]{32}$/;
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

/** The invite behind a link, or null when it can't be used (any more). */
export async function findInvite(db: AppDatabase, token: unknown) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const invite = await db
    .select({
      id: serverInvites.id,
      server: { id: servers.id, slug: servers.slug, ownerId: servers.ownerId },
    })
    .from(serverInvites)
    .innerJoin(servers, eq(servers.id, serverInvites.serverId))
    .where(
      and(
        eq(serverInvites.tokenHash, await hashToken(token)),
        gt(serverInvites.expiresAt, new Date())
      )
    )
    .get();
  return invite ?? null;
}

/** Make a link that lets one person become a manager. It is shown only once. */
export const createServerInvite = server$(async function (serverId: number) {
  const access = await getServerAccess(this, serverId, 'owner');
  if ('error' in access) return fail(access.error);
  const { db, server } = access;

  const open = await db.$count(serverInvites, openInvites(server.id));
  if (open >= LIMITS.maxInvites)
    return fail(
      `You can have at most ${LIMITS.maxInvites} open invites. Revoke one first.`
    );

  const token = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const now = Date.now();
  const invite = await db
    .insert(serverInvites)
    .values({
      serverId: server.id,
      tokenHash: await hashToken(token),
      createdAt: new Date(now),
      expiresAt: new Date(now + INVITE_TTL_MS),
    })
    .returning({ id: serverInvites.id, expiresAt: serverInvites.expiresAt })
    .get();
  return {
    success: true as const,
    invite,
    url: `${this.url.origin}/serverlist/invite/${token}/`,
  };
});

export const revokeServerInvite = server$(async function (
  serverId: number,
  inviteId: number
) {
  const access = await getServerAccess(this, serverId, 'owner');
  if ('error' in access) return fail(access.error);
  await access.db
    .delete(serverInvites)
    .where(
      and(
        eq(serverInvites.id, Number(inviteId)),
        eq(serverInvites.serverId, access.server.id)
      )
    );
  return { success: true as const };
});

/** Use up an invite to become a manager of its listing. */
export const acceptServerInvite = server$(async function (token: string) {
  const userId = sessionUserId(this);
  if (!userId) return fail('You must be logged in.');
  const db = getDB();
  const invite = await findInvite(db, token);
  if (!invite) return fail(INVITE_GONE);
  const { server } = invite;

  // None of these spend the invite, so it still works for someone else.
  const role = await getServerRole(db, this, server);
  if (role === 'owner' || role === 'manager')
    return fail('You already manage this listing.');
  const managers = await db.$count(
    serverManagers,
    eq(serverManagers.serverId, server.id)
  );
  if (managers >= LIMITS.maxManagers)
    return fail(
      `This listing already has ${LIMITS.maxManagers} managers. Ask its owner to make room.`
    );

  // Deleting it is what spends it, so when two people click at once only the
  // one whose delete found it gets in.
  const spent = await db
    .delete(serverInvites)
    .where(eq(serverInvites.id, invite.id))
    .returning({ id: serverInvites.id });
  if (spent.length === 0) return fail(INVITE_GONE);
  await db
    .insert(serverManagers)
    .values({ serverId: server.id, userId, createdAt: new Date() })
    .onConflictDoNothing();
  return { success: true as const, slug: server.slug };
});

// ---------- Managers ----------

/** Take someone off a listing. Managers may only do this to themselves. */
export const removeServerManager = server$(async function (
  serverId: number,
  userId: string
) {
  const leaving = userId === sessionUserId(this);
  const access = await getServerAccess(
    this,
    serverId,
    leaving ? 'manager' : 'owner'
  );
  if ('error' in access) return fail(access.error);
  await access.db
    .delete(serverManagers)
    .where(isManager(access.server.id, String(userId)));
  return { success: true as const };
});

/** Hand a listing to one of its managers. The old owner stays on as one. */
export const transferServer = server$(async function (
  serverId: number,
  userId: string
) {
  const access = await getServerAccess(this, serverId, 'owner');
  if ('error' in access) return fail(access.error);
  const { db, server } = access;

  // Accepting an invite is how they agreed to be part of this listing, so it
  // can't be given to just anyone.
  const target = isManager(server.id, String(userId));
  if ((await db.$count(serverManagers, target)) === 0)
    return fail('Only a manager of this listing can become its owner.');
  if (await atListingLimit(db, userId))
    return fail(
      `They already own ${LIMITS.maxServersPerOwner} listings, which is the most one account can have.`
    );

  const now = new Date();
  const update = db
    .update(servers)
    .set({
      ownerId: userId,
      updatedAt: now,
      ...(server.ownerId ? {} : noVotifier),
    })
    .where(eq(servers.id, server.id));
  const promote = db.delete(serverManagers).where(target);
  await db.batch(
    server.ownerId
      ? [
          update,
          promote,
          db
            .insert(serverManagers)
            .values({
              serverId: server.id,
              userId: server.ownerId,
              createdAt: now,
            })
            .onConflictDoNothing(),
        ]
      : [update, promote]
  );
  return { success: true as const };
});
