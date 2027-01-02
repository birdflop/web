import { server$, type RequestEventBase } from '@qwik.dev/router';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import { getDB, serverReports, servers, users } from '../db';

/** More than this are left for the next time the list is loaded. */
const MAX_REPORTS = 100;

/** Open reports with the listing each is about, newest first. */
export async function getServerReports(event: RequestEventBase) {
  if (!checkAdmin(event)) return [];
  event.headers.set('Cache-Control', 'private, no-store');
  return getDB()
    .select({
      id: serverReports.id,
      reason: serverReports.reason,
      details: serverReports.details,
      createdAt: serverReports.createdAt,
      reporter: users.name,
      server: { id: servers.id, name: servers.name, slug: servers.slug },
    })
    .from(serverReports)
    .innerJoin(servers, eq(servers.id, serverReports.serverId))
    .leftJoin(users, eq(users.id, serverReports.reporterId))
    .where(eq(serverReports.resolved, false))
    .orderBy(desc(serverReports.createdAt))
    .limit(MAX_REPORTS);
}

export const listServerReports = server$(async function () {
  return getServerReports(this);
});

/**
 * Close the given reports about a listing. Takes ids rather than closing all
 * of them, so one that came in since the list was loaded isn't missed.
 */
export const resolveServerReports = server$(async function (
  serverId: number,
  reportIds: number[]
) {
  if (!checkAdmin(this) || !Array.isArray(reportIds)) return false;
  await getDB()
    .update(serverReports)
    .set({ resolved: true })
    .where(
      and(
        eq(serverReports.serverId, serverId),
        inArray(serverReports.id, reportIds.slice(0, 100))
      )
    );
  return true;
});
