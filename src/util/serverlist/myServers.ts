import type { RequestEventBase } from '@qwik.dev/router';
import { getDB } from '~/util/db';
import { sessionUserId } from './access';
import { getMissedRewards } from './delivery';
import { getUserServers } from './queries';

/** The listings the signed-in user owns or manages. */
export async function getMyServers(event: RequestEventBase) {
  const userId = sessionUserId(event);
  if (!userId) return [];
  const db = getDB();
  const { rows, statuses } = await getUserServers(db, userId);
  const missed = await getMissedRewards(
    db,
    rows.map((server) => server.id)
  );
  return rows.map((server) => ({
    server,
    status: statuses[server.id] ?? null,
    role: server.ownerId === userId ? ('owner' as const) : ('manager' as const),
    missedRewards: missed.get(server.id) ?? 0,
  }));
}
