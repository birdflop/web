// Player history and uptime, measured by our own status polls.
//
// refreshStoredStatuses folds each poll into an hourly row (serverStatusHourly).
// An hour without a row is one we never polled: it is unknown, not downtime.

import { and, asc, eq, gt, lte, sql } from 'drizzle-orm';
import type { ServerStatus } from '@birdflop/mc-status';
import { serverStatusHourly, type AppDatabase } from '~/util/db';
import {
  HISTORY_DAYS,
  hourOf,
  summarizeHistory,
  type ServerHistory,
} from './historySeries';

const HISTORY_HOURS = HISTORY_DAYS * 24;

/** Query that adds one poll result to the listing's current hour. */
export function recordHistoryQuery(
  db: AppDatabase,
  serverId: number,
  status: ServerStatus | null,
  checkedAt: Date
) {
  const online = status?.online ? 1 : 0;
  const players = status?.online ? status.players.online : 0;
  const t = serverStatusHourly;
  return db
    .insert(t)
    .values({
      serverId,
      hour: hourOf(checkedAt.getTime()),
      checks: 1,
      onlineChecks: online,
      playersSum: players,
      playersPeak: players,
    })
    .onConflictDoUpdate({
      target: [t.serverId, t.hour],
      set: {
        checks: sql`${t.checks} + 1`,
        onlineChecks: sql`${t.onlineChecks} + ${online}`,
        playersSum: sql`${t.playersSum} + ${players}`,
        playersPeak: sql`max(${t.playersPeak}, ${players})`,
      },
    });
}

/** Drop rows older than the history window. */
export async function pruneServerHistory(db: AppDatabase, now = Date.now()) {
  await db
    .delete(serverStatusHourly)
    .where(lte(serverStatusHourly.hour, hourOf(now) - HISTORY_HOURS));
}

/** The listing's tracked history, or null when there is none (yet). */
export async function getServerHistory(
  db: AppDatabase,
  serverId: number
): Promise<ServerHistory | null> {
  const now = Date.now();
  try {
    const rows = await db
      .select()
      .from(serverStatusHourly)
      .where(
        and(
          eq(serverStatusHourly.serverId, serverId),
          gt(serverStatusHourly.hour, hourOf(now) - HISTORY_HOURS)
        )
      )
      .orderBy(asc(serverStatusHourly.hour))
      .all();
    return summarizeHistory(rows, now);
  } catch (err) {
    // An extra on the page; never worth failing the whole listing for.
    console.error('Error loading server history:', err);
    return null;
  }
}
