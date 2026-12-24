// Listing query: ranking, filtering and paging entirely in SQL.
//
// Votes, edition, tags and text search come from the listing tables. Status
// fields (online, version, current players) come from the `serverStatus`
// table, which the every-minute cron keeps fresh (see refreshStoredStatuses in
// ./status) — a list request never pings a server.

import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import {
  type AppDatabase,
  servers,
  serverStatus,
  serverVotes,
  users,
  type Server,
  type User,
} from '~/util/db';
import {
  STORED_STATUS_MAX_AGE_MS,
  storedRowToStatus,
  type ServerStatus,
} from './status';
import {
  isServerTag,
  type ServerAccess,
  type ServerLanguage,
  type ServerRegion,
  type ServerSort,
  type ServerTag,
} from './constants';
import { supportsVersion } from './versions';

// Public projection of a listing. Loader payloads are visible to every
// visitor, so NuVotifier delivery secrets and the owner's account row (which
// carries their email/settings) must never leave the server.
// Plugins are dropped when the owner made them private; the hidden list is
// owner-only too, so `plugins` arrives here already filtered (or null).
export type PublicServer = Omit<
  Server,
  'votifierHost' | 'votifierPort' | 'votifierToken' | 'hiddenPlugins'
>;
export interface PublicOwner {
  name: string | null;
  image: string | null;
}
export interface PublicServerWithVotes extends PublicServer {
  monthlyVotes: number;
  totalVotes: number;
  owner: PublicOwner | null;
}

function publicPlugins(
  plugins: Server['plugins'],
  isPublic: boolean,
  hidden: string[] | null | undefined
): Server['plugins'] {
  if (!isPublic || !plugins) return null;
  const hiddenIds = new Set(hidden ?? []);
  return Object.fromEntries(
    Object.entries(plugins).filter(
      ([key, plugin]) =>
        !hiddenIds.has(key) && !hiddenIds.has(String(plugin.id))
    )
  );
}

export function toPublicServer(server: Server): PublicServer {
  const {
    votifierHost: _host,
    votifierPort: _port,
    votifierToken: _token,
    hiddenPlugins,
    plugins,
    ...pub
  } = server;
  return {
    ...pub,
    plugins: publicPlugins(plugins, pub.pluginsPublic, hiddenPlugins),
  };
}

export function toPublicOwner(owner: User | null): PublicOwner | null {
  return owner ? { name: owner.name, image: owner.image } : null;
}

export interface ServerListParams {
  page: number;
  perPage: number;
  search: string;
  edition: 'all' | 'java' | 'bedrock';
  tag: ServerTag | null;
  sort: ServerSort;
  onlineOnly: boolean;
  version: string;
  region?: ServerRegion | null;
  language?: ServerLanguage | null;
  access?: ServerAccess | null;
  verifiedOnly?: boolean;
}

export interface ServerListResult {
  rows: PublicServerWithVotes[];
  total: number;
  /** The page actually returned (requested page clamped to the last page). */
  page: number;
  statuses: Record<number, ServerStatus | null>;
}

export function startOfMonthMs(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
}

/** This month's and all-time vote counts for one listing. */
export async function getServerVoteCounts(
  db: AppDatabase,
  serverId: number
): Promise<{ monthlyVotes: number; totalVotes: number }> {
  const monthStart = startOfMonthMs();
  const row = await db
    .select({
      monthlyVotes: sql<number>`COALESCE(SUM(CASE WHEN ${serverVotes.createdAt} >= ${monthStart} THEN 1 ELSE 0 END), 0)`,
      totalVotes: sql<number>`COUNT(*)`,
    })
    .from(serverVotes)
    .where(eq(serverVotes.serverId, serverId))
    .get();
  return {
    monthlyVotes: Number(row?.monthlyVotes ?? 0),
    totalVotes: Number(row?.totalVotes ?? 0),
  };
}

/** Escape LIKE wildcards so user input matches literally (ESCAPE '\\'). */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function containsInsensitive(column: SQLiteColumn, value: string): SQL {
  return sql`${column} LIKE ${`%${escapeLike(value)}%`} ESCAPE '\\'`;
}

// Stored status counts as online only while it is fresh (mirrors
// storedRowToStatus), so a starved cron can't keep dead servers "online".
function onlineCondition(now: number): SQL {
  return sql`(${serverStatus.online} = 1 AND ${serverStatus.checkedAt} >= ${now - STORED_STATUS_MAX_AGE_MS})`;
}

/** Ids of the listings that support a version (see ./versions). */
async function idsSupportingVersion(
  db: AppDatabase,
  version: string
): Promise<number[]> {
  const rows = await db
    .select({
      id: servers.id,
      minVersion: servers.minVersion,
      maxVersion: servers.maxVersion,
      statusVersion: serverStatus.version,
    })
    .from(servers)
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .all();
  return rows.filter((r) => supportsVersion(version, r)).map((r) => r.id);
}

async function buildWhere(
  db: AppDatabase,
  params: ServerListParams,
  now: number
): Promise<SQL | undefined> {
  const conditions: (SQL | undefined)[] = [];
  if (params.search)
    conditions.push(containsInsensitive(servers.name, params.search));
  if (params.edition === 'java')
    conditions.push(inArray(servers.edition, ['java', 'both']));
  else if (params.edition === 'bedrock')
    conditions.push(inArray(servers.edition, ['bedrock', 'both']));
  if (params.tag) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${servers.tags}) WHERE json_each.value = ${params.tag})`
    );
  }
  if (params.version) {
    const versionIds = await idsSupportingVersion(db, params.version);
    // One JSON parameter: D1 caps bound parameters at 100 per statement.
    conditions.push(
      sql`${servers.id} IN (SELECT value FROM json_each(${JSON.stringify(versionIds)}))`
    );
  }
  if (params.region) conditions.push(eq(servers.region, params.region));
  if (params.language) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${servers.languages}) WHERE json_each.value = ${params.language})`
    );
  }
  if (params.access) conditions.push(eq(servers[params.access], true));
  if (params.onlineOnly) conditions.push(onlineCondition(now));
  if (params.verifiedOnly) {
    // Admin-granted OR auto-detected (see src/util/serverlist/birdflop.ts).
    conditions.push(
      or(eq(servers.verified, true), eq(servers.birdflopHosted, true))
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}

// Offline listings sort last. One that has not been polled yet is not known to
// be offline, so a new submission keeps its place until the first ping.
function offlineLast(now: number): SQL {
  return sql`CASE WHEN ${serverStatus.checkedAt} IS NULL OR ${onlineCondition(now)} THEN 0 ELSE 1 END`;
}

function orderClause(sort: ServerSort, now: number): SQL[] {
  // Offline listings sink below everything, sponsored/featured ones included;
  // featured is then pinned on top within each group.
  const pinned = [offlineLast(now), desc(servers.featured)];
  switch (sort) {
    case 'newest':
      return [...pinned, desc(servers.createdAt)];
    case 'allTimeVotes':
      return [...pinned, desc(sql`totalVotes`)];
    case 'players':
      return [
        ...pinned,
        desc(
          sql`CASE WHEN ${onlineCondition(now)} THEN ${serverStatus.players} ELSE 0 END`
        ),
        desc(sql`monthlyVotes`),
      ];
    case 'votes':
    default:
      return [...pinned, desc(sql`monthlyVotes`)];
  }
}

async function selectRanked(
  db: AppDatabase,
  where: SQL | undefined,
  sort: ServerSort,
  now: number,
  limit: number,
  offset: number
): Promise<{
  rows: PublicServerWithVotes[];
  statuses: Record<number, ServerStatus | null>;
}> {
  const monthStart = startOfMonthMs();
  const result = await db
    .select({
      server: servers,
      owner: users,
      status: serverStatus,
      monthlyVotes:
        sql<number>`COALESCE(SUM(CASE WHEN ${serverVotes.createdAt} >= ${monthStart} THEN 1 ELSE 0 END), 0)`.as(
          'monthlyVotes'
        ),
      totalVotes: sql<number>`COUNT(${serverVotes.id})`.as('totalVotes'),
    })
    .from(servers)
    .leftJoin(users, eq(users.id, servers.ownerId))
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .leftJoin(serverVotes, eq(serverVotes.serverId, servers.id))
    .where(where)
    .groupBy(servers.id)
    .orderBy(...orderClause(sort, now))
    .limit(limit)
    .offset(offset);

  const statuses: Record<number, ServerStatus | null> = {};
  const rows = result.map((r) => {
    statuses[r.server.id] = storedRowToStatus(r.status, now);
    return {
      ...toPublicServer(r.server),
      monthlyVotes: Number(r.monthlyVotes),
      totalVotes: Number(r.totalVotes),
      owner: toPublicOwner(r.owner),
    };
  });
  return { rows, statuses };
}

/**
 * Pick one online listing at random, each weighted by its votes this month,
 * with its stored status. Null when no online listing has a vote this month.
 */
export async function pickServerByMonthlyVotes(db: AppDatabase): Promise<{
  server: PublicServerWithVotes;
  status: ServerStatus | null;
} | null> {
  const now = Date.now();
  const counts = await db
    .select({
      serverId: serverVotes.serverId,
      votes: sql<number>`COUNT(*)`,
    })
    .from(serverVotes)
    .innerJoin(serverStatus, eq(serverStatus.serverId, serverVotes.serverId))
    .where(
      and(
        sql`${serverVotes.createdAt} >= ${startOfMonthMs()}`,
        onlineCondition(now)
      )
    )
    .groupBy(serverVotes.serverId);

  const total = counts.reduce((sum, c) => sum + Number(c.votes), 0);
  if (total === 0) return null;

  let roll = Math.random() * total;
  const picked =
    counts.find((c) => (roll -= Number(c.votes)) < 0) ?? counts.at(-1)!;

  const { rows, statuses } = await selectRanked(
    db,
    eq(servers.id, picked.serverId),
    'votes',
    now,
    1,
    0
  );
  const server = rows[0];
  return server ? { server, status: statuses[server.id] ?? null } : null;
}

export interface TagCount {
  tag: ServerTag;
  count: number;
}

/** Gamemodes that have at least one listing, most listings first. */
export async function serverTagCounts(db: AppDatabase): Promise<TagCount[]> {
  const rows = await db.all<{ tag: string; count: number }>(
    sql`SELECT json_each.value AS tag, COUNT(DISTINCT ${servers.id}) AS count FROM ${servers}, json_each(${servers.tags}) GROUP BY json_each.value ORDER BY count DESC, tag`
  );
  return rows.flatMap(({ tag, count }) =>
    isServerTag(tag) ? [{ tag, count: Number(count) }] : []
  );
}

export interface VoteLeader {
  name: string;
  votes: number;
}

/**
 * The matching listings with the most votes this month. Unlike the list
 * itself, sponsored listings get no advantage here.
 */
export async function monthlyVoteLeaders(
  db: AppDatabase,
  params: ServerListParams,
  limit = 3
): Promise<VoteLeader[]> {
  const votes = sql<number>`COUNT(${serverVotes.id})`;
  const rows = await db
    .select({ name: servers.name, votes })
    .from(servers)
    .innerJoin(
      serverVotes,
      and(
        eq(serverVotes.serverId, servers.id),
        sql`${serverVotes.createdAt} >= ${startOfMonthMs()}`
      )
    )
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .where(await buildWhere(db, params, Date.now()))
    .groupBy(servers.id)
    .orderBy(desc(votes))
    .limit(limit);
  return rows.map((r) => ({ name: r.name, votes: Number(r.votes) }));
}

/** How many listings matching the filters are online right now. */
export async function countOnlineServers(
  db: AppDatabase,
  params: ServerListParams
): Promise<number> {
  const row = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(servers)
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .where(await buildWhere(db, { ...params, onlineOnly: true }, Date.now()))
    .get();
  return Number(row?.count ?? 0);
}

export async function queryServers(
  db: AppDatabase,
  params: ServerListParams
): Promise<ServerListResult> {
  const now = Date.now();
  const where = await buildWhere(db, params, now);

  const totalRow = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(servers)
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .where(where)
    .get();
  const total = Number(totalRow?.count ?? 0);

  // A page past the end (stale link, perPage change) shows the last page.
  const lastPage = Math.max(1, Math.ceil(total / params.perPage));
  const page = Math.min(Math.max(1, params.page), lastPage);
  if (total === 0) return { rows: [], total, page, statuses: {} };

  const { rows, statuses } = await selectRanked(
    db,
    where,
    params.sort,
    now,
    params.perPage,
    (page - 1) * params.perPage
  );
  return { rows, total, page, statuses };
}
