import { server$ } from '@qwik.dev/router';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import { getDB, serverReports, servers, users } from '../db';

/** Open reports with the listing each is about, newest first. */
export const listServerReports = server$(async function () {
  if (!checkAdmin(this)) return [];
  this.headers.set('Cache-Control', 'private, no-store');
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
    .limit(100);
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
