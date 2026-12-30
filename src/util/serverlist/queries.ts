// Listing query: ranking, filtering and paging entirely in SQL.
//
// Votes, edition, tags and text search come from the listing tables. Status
// fields (online, version, current players) come from the `serverStatus`
// table, which the every-minute cron keeps fresh (see refreshStoredStatuses in
// ./status) — a list request never pings a server.

import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import {
  type AppDatabase,
  serverManagers,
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
  isServerAccess,
  isServerLanguage,
  isServerRegion,
  isServerSort,
  isServerTag,
  isSponsored,
  LIMITS,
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
    featured: isSponsored(server),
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

/** The list's filters, sort and page from a URL. Bad values are ignored. */
export function parseServerListParams(sp: URLSearchParams): ServerListParams {
  const int = (name: string, fallback: number) => {
    const value = parseInt(sp.get(name) ?? '', 10);
    return Number.isFinite(value) ? Math.max(1, value) : fallback;
  };
  const pick = <T extends string>(
    name: string,
    is: (value: unknown) => value is T
  ) => {
    const value = sp.get(name);
    return is(value) ? value : null;
  };
  const edition = sp.get('edition');
  return {
    page: int('page', 1),
    perPage: Math.min(100, int('perPage', 20)),
    search: sp.get('search') || '',
    edition: edition === 'java' || edition === 'bedrock' ? edition : 'all',
    tag: pick('tag', isServerTag),
    sort: pick('sort', isServerSort) ?? 'votes',
    onlineOnly: sp.get('online') === 'true',
    version: (sp.get('version') || '').trim().slice(0, LIMITS.version),
    region: pick('region', isServerRegion),
    language: pick('language', isServerLanguage),
    access: pick('access', isServerAccess),
    verifiedOnly: sp.get('verified') === 'true',
  };
}

export interface ServerListResult {
  rows: PublicServerWithVotes[];
  total: number;
  /** How many listings matching the active filters are online right now. */
  online: number;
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

// Not LIKE: D1 refuses patterns over 50 bytes, which a pasted address can be.
function containsInsensitive(column: SQLiteColumn, value: string): SQL {
  return sql`instr(lower(${column}), lower(${value})) > 0`;
}

// Stored status counts as online only while it is fresh (mirrors
// storedRowToStatus), so a starved cron can't keep dead servers "online".
function onlineCondition(now: number): SQL {
  return sql`(${serverStatus.online} = 1 AND ${serverStatus.checkedAt} >= ${now - STORED_STATUS_MAX_AGE_MS})`;
}

// The SQL side of isSponsored.
function sponsoredCondition(now: number): SQL {
  return sql`(${servers.featured} = 1 AND (${servers.featuredUntil} IS NULL OR ${servers.featuredUntil} > ${now}))`;
}

/** Name, tagline, description, gamemodes and addresses. */
function searchCondition(search: string): SQL | undefined {
  const text = search.trim();
  // Pasted addresses often carry a port, which is stored separately.
  const host = text.replace(/:\d+$/, '');
  return or(
    containsInsensitive(servers.name, text),
    containsInsensitive(servers.shortDescription, text),
    containsInsensitive(servers.description, text),
    containsInsensitive(servers.tags, text),
    containsInsensitive(servers.javaHost, host),
    containsInsensitive(servers.bedrockHost, host)
  );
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
): Promise<{ where: SQL | undefined; empty: boolean }> {
  const conditions: (SQL | undefined)[] = [];
  if (params.search) conditions.push(searchCondition(params.search));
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
    if (versionIds.length === 0) return { where: undefined, empty: true };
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
  return {
    where: conditions.length ? and(...conditions) : undefined,
    empty: false,
  };
}

// Offline listings sort last. One that has not been polled yet is not known to
// be offline, so a new submission keeps its place until the first ping.
function offlineLast(now: number): SQL {
  return sql`CASE WHEN ${serverStatus.checkedAt} IS NULL OR ${onlineCondition(now)} THEN 0 ELSE 1 END`;
}

function orderClause(sort: ServerSort, now: number, search = ''): SQL[] {
  const pinned = [
    // Someone who typed a server's name wants that server, ahead of any that
    // only mention it.
    ...(search
      ? [
          sql`CASE WHEN ${containsInsensitive(servers.name, search.trim())} THEN 0 ELSE 1 END`,
        ]
      : []),
    // Offline listings sink below everything, sponsored/featured ones included;
    // featured is then pinned on top within each group.
    offlineLast(now),
    desc(sponsoredCondition(now)),
  ];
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

interface RankedServers {
  rows: PublicServerWithVotes[];
  statuses: Record<number, ServerStatus | null>;
}

async function selectRanked(
  db: AppDatabase,
  where: SQL | undefined,
  order: SQL[],
  now: number,
  limit: number,
  offset: number
): Promise<RankedServers> {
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
    .orderBy(...order)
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

/** One listing with its votes and last polled status, or null. */
export async function getListedServer(
  db: AppDatabase,
  where: SQL
): Promise<{
  server: PublicServerWithVotes;
  status: ServerStatus | null;
} | null> {
  const { rows, statuses } = await selectRanked(
    db,
    where,
    [],
    Date.now(),
    1,
    0
  );
  const server = rows[0];
  return server ? { server, status: statuses[server.id] ?? null } : null;
}

/** Matches the listings someone owns or manages. */
export function managedBy(db: AppDatabase, userId: string): SQL | undefined {
  return or(
    eq(servers.ownerId, userId),
    inArray(
      servers.id,
      db
        .select({ id: serverManagers.serverId })
        .from(serverManagers)
        .where(eq(serverManagers.userId, userId))
    )
  );
}

/**
 * Every listing someone owns or manages, their own first. As the public sees
 * them, so without hidden plugins: never save these rows back.
 */
export async function getUserServers(
  db: AppDatabase,
  userId: string
): Promise<RankedServers> {
  return selectRanked(
    db,
    managedBy(db, userId),
    [desc(sql`${servers.ownerId} IS ${userId}`), asc(servers.name)],
    Date.now(),
    // Bounded by how many listings one person can own and be invited to.
    1000,
    0
  );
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

  return getListedServer(db, eq(servers.id, picked.serverId));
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

/** How many listings matching the filters are online right now. */
export async function countOnlineServers(
  db: AppDatabase,
  params: ServerListParams
): Promise<number> {
  const { where, empty } = await buildWhere(
    db,
    { ...params, onlineOnly: true },
    Date.now()
  );
  if (empty) return 0;
  const row = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(servers)
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .where(where)
    .get();
  return Number(row?.count ?? 0);
}

export async function queryServers(
  db: AppDatabase,
  params: ServerListParams
): Promise<ServerListResult> {
  const now = Date.now();
  const { where, empty } = await buildWhere(db, params, now);
  if (empty) return { rows: [], total: 0, online: 0, page: 1, statuses: {} };

  const countRow = await db
    .select({
      total: sql<number>`COUNT(*)`,
      online: params.onlineOnly
        ? sql<number>`COUNT(*)`
        : sql<number>`COALESCE(SUM(CASE WHEN ${onlineCondition(now)} THEN 1 ELSE 0 END), 0)`,
    })
    .from(servers)
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .where(where)
    .get();
  const total = Number(countRow?.total ?? 0);
  const online = Number(countRow?.online ?? 0);

  // A page past the end (stale link, perPage change) shows the last page.
  const lastPage = Math.max(1, Math.ceil(total / params.perPage));
  const page = Math.min(Math.max(1, params.page), lastPage);
  if (total === 0) return { rows: [], total, online, page, statuses: {} };

  const { rows, statuses } = await selectRanked(
    db,
    where,
    orderClause(params.sort, now, params.search),
    now,
    params.perPage,
    (page - 1) * params.perPage
  );
  return { rows, total, online, page, statuses };
}
