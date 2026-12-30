// Who may change a listing. Every server function that does goes through
// getServerAccess, so the rules live here and nowhere else.

import type { Session } from '@auth/qwik';
import type { RequestEventBase } from '@qwik.dev/router';
import { and, eq } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import {
  getDB,
  serverManagers,
  servers,
  type AppDatabase,
  type Server,
} from '~/util/db';
import { isOwnerRole, type ServerRole } from './constants';

/** What a server function returns when it didn't go through. */
export const fail = (error: string) => ({ success: false as const, error });

export function sessionUserId(event: RequestEventBase): string | undefined {
  const session = event.sharedMap.get('session') as Session | undefined;
  return session?.user?.id;
}

/** The signed-in user's role on a listing, or null when they have none. */
export async function getServerRole(
  db: AppDatabase,
  event: RequestEventBase,
  server: Pick<Server, 'id' | 'ownerId'>
): Promise<ServerRole | null> {
  const userId = sessionUserId(event);
  if (!userId) return null;
  if (server.ownerId === userId) return 'owner';
  if (checkAdmin(event)) return 'admin';
  const manager = await db
    .select({ userId: serverManagers.userId })
    .from(serverManagers)
    .where(
      and(
        eq(serverManagers.serverId, server.id),
        eq(serverManagers.userId, userId)
      )
    )
    .get();
  return manager ? 'manager' : null;
}

export interface ServerAccess {
  db: AppDatabase;
  userId: string;
  server: Server;
}

/**
 * The listing, once the caller turns out to be allowed to change it, or the
 * error to show them. Ask for `owner` for anything a manager may not do.
 */
export async function getServerAccess(
  event: RequestEventBase,
  // Types don't survive the server$ boundary, so it is checked here.
  serverId: unknown,
  need: 'manager' | 'owner' = 'manager'
): Promise<ServerAccess | { error: string }> {
  const userId = sessionUserId(event);
  if (!userId) return { error: 'You must be logged in.' };

  const db = getDB();
  const server = Number.isInteger(serverId)
    ? await db
        .select()
        .from(servers)
        .where(eq(servers.id, serverId as number))
        .get()
    : undefined;
  if (!server) return { error: 'Listing not found.' };

  const role = await getServerRole(db, event, server);
  if (!role) return { error: 'You do not manage this listing.' };
  if (need === 'owner' && !isOwnerRole(role))
    return { error: 'Only the owner of this listing can do that.' };
  return { db, userId, server };
}
