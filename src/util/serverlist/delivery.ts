// Getting votes to a server's NuVotifier, so voters get their reward.
//
// A vote is sent once while the voter waits. Until that succeeds it stays
// queued on its own row (votifierRetryAt), and the every-minute cron keeps
// trying for most of a day. Retries use the listing's current settings, so
// fixing a wrong token also delivers the votes that were missed.

import { and, asc, desc, eq, gte, isNotNull, lte, sql } from 'drizzle-orm';
import {
  servers,
  serverVotes,
  type AppDatabase,
  type Server,
  type ServerVote,
} from '~/util/db';
import { DEFAULT_VOTIFIER_PORT } from './constants';
import { mapWithConcurrency } from './status';
import {
  sendVotifierV2,
  type VotifierFailure,
  type VotifierResult,
} from './votifier';

const MINUTE = 60 * 1000;
// How long to wait after each failed attempt; about 22 hours in all, which is
// inside the day a voter's IP address is kept for.
const RETRY_DELAYS_MS = [1, 5, 15, 60, 180, 360, 720].map((m) => m * MINUTE);
const BATCH_SIZE = 50;
// What the owner is shown covers this many days.
const SUMMARY_DAYS = 7;
const summaryStart = () =>
  new Date(Date.now() - SUMMARY_DAYS * 24 * 60 * MINUTE);

type VotifierSettings = Pick<
  Server,
  'votifierHost' | 'votifierPort' | 'votifierToken'
>;

/** When to try again after this many attempts, or null to give up. */
export function nextRetryAt(attempts: number, now: number): Date | null {
  const delay = RETRY_DELAYS_MS[attempts - 1];
  return delay === undefined ? null : new Date(now + delay);
}

/** Send one vote. False when the listing has no Votifier set up. */
export async function sendVote(
  server: VotifierSettings,
  vote: { username: string; address: string | null; timestamp: number }
): Promise<VotifierResult | false> {
  if (!server.votifierHost || !server.votifierToken) return false;
  return sendVotifierV2(
    {
      host: server.votifierHost,
      port: server.votifierPort ?? DEFAULT_VOTIFIER_PORT,
      token: server.votifierToken,
    },
    {
      username: vote.username,
      // NuVotifier can hold a token per service, so this must stay the same
      // for real votes, retries and test votes.
      serviceName: 'birdflop.com',
      address: vote.address ?? '0.0.0.0',
      timestamp: vote.timestamp,
    }
  );
}

/** Store how an attempt went. A failure keeps the retry already scheduled. */
export async function recordDelivery(
  db: AppDatabase,
  voteId: number,
  result: VotifierResult | false
): Promise<void> {
  const set: Partial<ServerVote> = !result
    ? { votifierRetryAt: null, votifierFailure: null }
    : result.delivered
      ? {
          votifierDelivered: true,
          votifierRetryAt: null,
          votifierFailure: null,
        }
      : { votifierFailure: result.reason ?? 'internal' };
  try {
    await db.update(serverVotes).set(set).where(eq(serverVotes.id, voteId));
  } catch (err) {
    console.error(`Error recording delivery of vote ${voteId}:`, err);
  }
}

/**
 * Cron job: retry the votes that are due. Each one is rescheduled before it is
 * sent and only if nobody else got to it first, so runs that overlap never
 * reward a vote twice. Returns how many were delivered.
 */
export async function retryVoteDeliveries(
  db: AppDatabase,
  concurrency = 5
): Promise<number> {
  const now = Date.now();
  const due = await db
    .select({
      vote: serverVotes,
      server: {
        id: servers.id,
        votifierHost: servers.votifierHost,
        votifierPort: servers.votifierPort,
        votifierToken: servers.votifierToken,
      },
    })
    .from(serverVotes)
    .innerJoin(servers, eq(servers.id, serverVotes.serverId))
    .where(
      and(
        isNotNull(serverVotes.votifierRetryAt),
        lte(serverVotes.votifierRetryAt, new Date(now))
      )
    )
    .orderBy(asc(serverVotes.votifierRetryAt))
    .limit(BATCH_SIZE)
    .all();
  if (due.length === 0) return 0;

  const claims = due.map(({ vote }) => {
    const attempts = vote.votifierAttempts + 1;
    return db
      .update(serverVotes)
      .set({
        votifierAttempts: attempts,
        votifierRetryAt: nextRetryAt(attempts, now),
      })
      .where(
        and(
          eq(serverVotes.id, vote.id),
          eq(serverVotes.votifierRetryAt, vote.votifierRetryAt!)
        )
      )
      .returning({ id: serverVotes.id });
  });
  const [first, ...rest] = claims;
  const claimed = await db.batch([first, ...rest]);

  const byServer = new Map<number, typeof due>();
  for (const [i, row] of due.entries()) {
    if (claimed[i].length === 0) continue;
    const votes = byServer.get(row.server.id);
    if (votes) votes.push(row);
    else byServer.set(row.server.id, [row]);
  }
  const delivered = await mapWithConcurrency(
    [...byServer.values()],
    concurrency,
    async (votes) => {
      let count = 0;
      // Every failure is about the server (down, or a wrong token), so its
      // other votes would fail the same way.
      let failed: VotifierResult | undefined;
      for (const { vote, server } of votes) {
        const result =
          failed ??
          (await sendVote(server, {
            username: vote.username,
            address: vote.ip,
            timestamp: vote.createdAt.getTime(),
          }));
        if (result && result.delivered) count++;
        else if (result) failed = result;
        await recordDelivery(db, vote.id, result);
      }
      return count;
    }
  );
  return delivered.reduce((sum, count) => sum + count, 0);
}

/** How many recent rewards each of these listings has outstanding. */
export async function getMissedRewards(
  db: AppDatabase,
  serverIds: number[]
): Promise<Map<number, number>> {
  const rows = await db
    .select({ id: serverVotes.serverId, count: sql<number>`COUNT(*)` })
    .from(serverVotes)
    .where(
      and(
        // One JSON parameter: D1 caps bound parameters at 100 per statement.
        sql`${serverVotes.serverId} IN (SELECT value FROM json_each(${JSON.stringify(serverIds)}))`,
        gte(serverVotes.createdAt, summaryStart()),
        isNotNull(serverVotes.votifierFailure)
      )
    )
    .groupBy(serverVotes.serverId)
    .all();
  return new Map(rows.map(({ id, count }) => [id, Number(count)]));
}

export interface DeliverySummary {
  /** Votes from the last SUMMARY_DAYS days, by what became of their reward. */
  delivered: number;
  waiting: number;
  failed: number;
  /** What went wrong most recently; null when nothing is outstanding. */
  failure: VotifierFailure | null;
}

/** How a listing's rewards have been getting through, for its managers. */
export async function getDeliverySummary(
  db: AppDatabase,
  serverId: number
): Promise<DeliverySummary> {
  const recent = and(
    eq(serverVotes.serverId, serverId),
    gte(serverVotes.createdAt, summaryStart())
  );
  const { votifierDelivered, votifierRetryAt, votifierFailure } = serverVotes;
  const [counts, last] = await Promise.all([
    db
      .select({
        delivered: sql<number>`COUNT(CASE WHEN ${votifierDelivered} = 1 THEN 1 END)`,
        waiting: sql<number>`COUNT(${votifierRetryAt})`,
        failed: sql<number>`COUNT(CASE WHEN ${votifierRetryAt} IS NULL THEN ${votifierFailure} END)`,
      })
      .from(serverVotes)
      .where(recent)
      .get(),
    db
      .select({ failure: votifierFailure })
      .from(serverVotes)
      .where(and(recent, isNotNull(votifierFailure)))
      .orderBy(desc(serverVotes.createdAt))
      .limit(1)
      .get(),
  ]);
  return {
    delivered: Number(counts?.delivered ?? 0),
    waiting: Number(counts?.waiting ?? 0),
    failed: Number(counts?.failed ?? 0),
    failure: last?.failure ?? null,
  };
}
