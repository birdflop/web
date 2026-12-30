// What the hourly cron forgets.

import { and, isNotNull, lte } from 'drizzle-orm';
import {
  serverInvites,
  serverReports,
  serverVotes,
  type AppDatabase,
} from '~/util/db';
import { REPORT_COOLDOWN_MS, VOTE_COOLDOWN_MS } from './constants';

/**
 * Clear IP addresses that have served their purpose. They are only kept to
 * enforce the vote and report cooldowns.
 */
export async function clearOldIps(db: AppDatabase, now = Date.now()) {
  await db
    .update(serverVotes)
    .set({ ip: null })
    .where(
      and(
        isNotNull(serverVotes.ip),
        lte(serverVotes.createdAt, new Date(now - VOTE_COOLDOWN_MS))
      )
    );
  await db
    .update(serverReports)
    .set({ ip: null })
    .where(
      and(
        isNotNull(serverReports.ip),
        lte(serverReports.createdAt, new Date(now - REPORT_COOLDOWN_MS))
      )
    );
}

/** Drop invite links nobody accepted in time. */
export async function pruneInvites(db: AppDatabase, now = Date.now()) {
  await db
    .delete(serverInvites)
    .where(lte(serverInvites.expiresAt, new Date(now)));
}
