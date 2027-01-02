import {
  sqliteTable,
  integer,
  text,
  primaryKey,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import type { AdapterAccountType } from '@auth/qwik/adapters';
import { sql } from 'drizzle-orm/sql/sql';
import { rgbPreset } from '../src/util/rgb/presets';
import { Settings } from '../src/routes/layout';
import type {
  ServerEdition,
  ServerLanguage,
  ServerRegion,
  ServerTag,
} from '../src/util/serverlist/constants';
import type { PluginType } from '../src/util/plugins/ServerPlugin';
import type { PluginsStoreType, ServerType } from '../src/util/plugins/types';
import type {
  ServersPulseLinkStatus,
  ServersPulseListing,
} from '../src/util/serverlist/serverspulse';
import type { VotifierFailure } from '../src/util/serverlist/votifier';
import type {
  Category,
  Channel,
  GameVersion,
  License,
  Platform,
  PluginLinks,
} from '../src/util/pluginRepo/types';

// -------------------- User --------------------
export const users = sqliteTable('user', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  // Discord usernames can be reassigned. The account table holds the stable ID.
  username: text('username'),
  email: text('email').unique(),
  emailVerified: integer('emailVerified', { mode: 'timestamp_ms' }),
  image: text('image'),
  privatePresets: text('privatePresets', { mode: 'json' }).$type<rgbPreset[]>(),
  settings: text('settings', { mode: 'json' }).$type<Settings>(),
  plugins: text('plugins', { mode: 'json' }).$type<PluginsStoreType>(),
  createdAt: integer('createdAt', { mode: 'timestamp_ms' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp_ms' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export type User = typeof users.$inferSelect;

// -------------------- Account --------------------
export const accounts = sqliteTable(
  'account',
  {
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AdapterAccountType>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('providerAccountId').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (account) => ({
    compoundKey: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  })
);

// A request can only be redeemed by a fresh, verified Discord sign-in.
export const discordRecoveries = sqliteTable('discordRecovery', {
  userId: text('userId')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  requestId: text('requestId').notNull().unique(),
  originalDiscordId: text('originalDiscordId').notNull(),
  newDiscordId: text('newDiscordId').notNull(),
  expires: integer('expires').notNull(),
  approvedBy: text('approvedBy'),
});

// -------------------- Session --------------------
export const sessions = sqliteTable('session', {
  sessionToken: text('sessionToken').primaryKey(),
  userId: text('userId')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: integer('expires', { mode: 'timestamp_ms' }).notNull(),
});

export const verificationTokens = sqliteTable(
  'verificationToken',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: integer('expires', { mode: 'timestamp_ms' }).notNull(),
  },
  (verificationToken) => ({
    compositePk: primaryKey({
      columns: [verificationToken.identifier, verificationToken.token],
    }),
  })
);

// -------------------- Presets --------------------
export const presets = sqliteTable('presets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  author: text('author').notNull(),
  userId: text('userId').references(() => users.id),
  description: text('description'),
  preset: text('preset', { mode: 'json' })
    .$type<rgbPreset>()
    .notNull()
    .unique(),
  colorVector: text('colorVector', { mode: 'json' }).$type<number[]>(),
  saves: integer('saves').default(0).notNull(),
  createdAt: integer('createdAt', { mode: 'timestamp_ms' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  pending: integer('pending', { mode: 'boolean' }).default(true).notNull(),
});

export type PublicPreset = typeof presets.$inferSelect;
export type PresetAuthor = Pick<User, 'id' | 'name' | 'image'>;
export interface PublicPresetWithUser extends PublicPreset {
  user: PresetAuthor | null;
}
export interface PresetPartial extends Omit<
  PublicPresetWithUser,
  | 'id'
  | 'author'
  | 'user'
  | 'userId'
  | 'description'
  | 'createdAt'
  | 'pending'
  | 'saves'
  | 'colorVector'
> {
  id?: number;
  author?: string;
  user?: PresetAuthor | null;
  userId?: string | null;
  description?: string | null;
  createdAt?: Date;
  pending?: boolean;
  saves?: number;
  colorVector?: number[] | null;
}
export type PublicPresetInsert = typeof presets.$inferInsert;
export type PublicPresetSubmission = Omit<
  PublicPresetInsert,
  'userId' | 'author'
>;

// -------------------- Saved Presets (Join Table) --------------------
export const savedPresets = sqliteTable(
  'savedPresets',
  {
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    presetId: integer('presetId')
      .notNull()
      .references(() => presets.id, { onDelete: 'cascade' }),

    savedAt: integer('savedAt', { mode: 'timestamp_ms' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.presetId] })]
);

// -------------------- Server List --------------------
export const servers = sqliteTable(
  'servers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // Owner who submitted the listing. Kept on delete so listings survive
    // account removal, just unowned (and therefore admin-only to manage).
    ownerId: text('ownerId').references(() => users.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    shortDescription: text('shortDescription'),
    edition: text('edition').$type<ServerEdition>().notNull().default('java'),
    minVersion: text('minVersion'),
    maxVersion: text('maxVersion'),
    rgbPreset: text('rgbPreset', { mode: 'json' }).$type<rgbPreset>(),
    // Connection details. Java/Bedrock hosts are independent so a "both"
    // listing can point each edition at a different address.
    javaHost: text('javaHost'),
    javaPort: integer('javaPort'),
    bedrockHost: text('bedrockHost'),
    bedrockPort: integer('bedrockPort'),
    website: text('website'),
    discord: text('discord'),
    // An http(s) URL, or the path of an uploaded image, which only the upload
    // action may write (src/util/serverlist/uploads.ts).
    bannerUrl: text('bannerUrl'),
    tags: text('tags', { mode: 'json' })
      .$type<ServerTag[]>()
      .notNull()
      .default(sql`'[]'`),
    // Discovery filters. Unset until the owner fills them in.
    region: text('region').$type<ServerRegion>(),
    languages: text('languages', { mode: 'json' })
      .$type<ServerLanguage[]>()
      .notNull()
      .default(sql`'[]'`),
    cracked: integer('cracked', { mode: 'boolean' }).default(false).notNull(),
    whitelisted: integer('whitelisted', { mode: 'boolean' })
      .default(false)
      .notNull(),
    // NuVotifier (Votifier v2) token-protocol delivery details.
    votifierHost: text('votifierHost'),
    votifierPort: integer('votifierPort'),
    votifierToken: text('votifierToken'),
    // Sponsored / featured placement (admin-granted). Read both through
    // isSponsored: past featuredUntil the flag no longer counts, and without
    // an end date it lasts until an admin turns it off.
    featured: integer('featured', { mode: 'boolean' }).default(false).notNull(),
    featuredUntil: integer('featuredUntil', { mode: 'timestamp_ms' }),
    // Verified Birdflop host placement (admin-granted).
    verified: integer('verified', { mode: 'boolean' }).default(false).notNull(),
    plugins: text('plugins', { mode: 'json' }).$type<{
      [id: string]: PluginType;
    }>(),
    // Server software picked in the plugin updater (filters plugin versions).
    software: text('software')
      .$type<ServerType['software']>()
      .default('paper')
      .notNull(),
    // Plugins show on the public listing unless the owner turns them off,
    // and individual plugins (by id) can be left out. Kept apart from
    // `plugins` because the plugin updater rewrites that column wholesale.
    pluginsPublic: integer('pluginsPublic', { mode: 'boolean' })
      .default(true)
      .notNull(),
    hiddenPlugins: text('hiddenPlugins', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    // Auto-detected "hosted on Birdflop" flag. Set server-side by resolving
    // the listing's address against panel node IPs (see
    // src/util/serverlist/birdflop.ts) — never user-editable. Surfaces the
    // same badge as the admin-granted `verified` flag.
    birdflopHosted: integer('birdflopHosted', { mode: 'boolean' })
      .default(false)
      .notNull(),
    birdflopCheckedAt: integer('birdflopCheckedAt', { mode: 'timestamp_ms' }),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: integer('updatedAt', { mode: 'timestamp_ms' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (t) => [
    index('servers_owner_idx').on(t.ownerId),
    index('servers_featured_idx').on(t.featured),
    index('servers_verified_idx').on(t.verified),
  ]
);

export type Server = typeof servers.$inferSelect;
export type ServerInsert = typeof servers.$inferInsert;
export interface ServerWithVotes extends Server {
  monthlyVotes: number;
  totalVotes: number;
  owner?: User | null;
}

// -------------------- Server managers --------------------
// People the owner lets edit a listing. What they may do is decided in
// src/util/serverlist/access.ts.
export const serverManagers = sqliteTable(
  'serverManagers',
  {
    serverId: integer('serverId')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.serverId, t.userId] }),
    index('serverManagers_user_idx').on(t.userId),
  ]
);

// One-time links that make whoever accepts one a manager. Only a hash of the
// token is kept, so a link can't be read back out of the database.
export const serverInvites = sqliteTable(
  'serverInvites',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    serverId: integer('serverId')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    tokenHash: text('tokenHash').notNull().unique(),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' }).notNull(),
    expiresAt: integer('expiresAt', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('serverInvites_server_idx').on(t.serverId)]
);

// -------------------- Previous listing URLs --------------------
// A listing's slug follows its name. The ones it gave up stay reserved for it
// and redirect to it (src/util/serverlist/slugs.ts).
export const serverSlugs = sqliteTable(
  'serverSlugs',
  {
    slug: text('slug').primaryKey(),
    serverId: integer('serverId')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('serverSlugs_server_idx').on(t.serverId)]
);

// -------------------- Server status (polled) --------------------
// Last known ping result per listing, refreshed in small batches by the
// every-minute cron (refreshStoredStatuses in src/util/serverlist/status.ts).
// List pages filter/sort on this table instead of pinging servers live.
// Timestamps are written explicitly as epoch ms — never rely on a
// CURRENT_TIMESTAMP default (it stores text and breaks comparisons).
export const serverStatus = sqliteTable(
  'serverStatus',
  {
    serverId: integer('serverId')
      .primaryKey()
      .references(() => servers.id, { onDelete: 'cascade' }),
    online: integer('online', { mode: 'boolean' }).notNull(),
    players: integer('players').notNull().default(0),
    maxPlayers: integer('maxPlayers').notNull().default(0),
    version: text('version'),
    // Raw MOTD (`§` codes, hex as `§#RRGGBB`) — render with MotdText.
    motd: text('motd'),
    // Favicon data URL (Java only).
    icon: text('icon'),
    // Which edition/address actually answered ("both" listings fall back
    // from Java to Bedrock).
    edition: text('edition').$type<'java' | 'bedrock'>().notNull(),
    host: text('host').notNull(),
    port: integer('port'),
    checkedAt: integer('checkedAt', { mode: 'timestamp_ms' }).notNull(),
    // An online listing failed its latest poll. The rest of the row is kept
    // until the next poll, which confirms it as offline if that fails too.
    missed: integer('missed', { mode: 'boolean' }).default(false).notNull(),
  },
  (t) => [
    index('serverStatus_checked_idx').on(t.checkedAt),
    index('serverStatus_online_players_idx').on(t.online, t.players),
  ]
);

export type StoredServerStatus = typeof serverStatus.$inferSelect;

// -------------------- Server history (hourly rollup) --------------------
// Every status poll is folded into one row per listing per hour, so uptime
// and player history cost a bounded number of rows however often we poll.
// Written next to serverStatus by refreshStoredStatuses and trimmed to
// HISTORY_DAYS by the cron (see src/util/serverlist/history.ts).
export const serverStatusHourly = sqliteTable(
  'serverStatusHourly',
  {
    serverId: integer('serverId')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    // Whole hours since the Unix epoch (UTC).
    hour: integer('hour').notNull(),
    checks: integer('checks').notNull(),
    onlineChecks: integer('onlineChecks').notNull(),
    // Summed over online checks only; divide by onlineChecks for the average.
    playersSum: integer('playersSum').notNull(),
    playersPeak: integer('playersPeak').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.serverId, t.hour] }),
    index('serverStatusHourly_hour_idx').on(t.hour),
  ]
);

export type ServerStatusHour = typeof serverStatusHourly.$inferSelect;

// -------------------- Server Votes --------------------
export const serverVotes = sqliteTable(
  'serverVotes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    serverId: integer('serverId')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    // Minecraft username supplied at vote time (voting requires no login).
    username: text('username').notNull(),
    // Only needed for the vote cooldown; the cron clears it after that
    // (clearOldIps in src/util/serverlist/retention.ts).
    ip: text('ip'),
    votifierDelivered: integer('votifierDelivered', { mode: 'boolean' })
      .default(false)
      .notNull(),
    // Undelivered votes are retried by the cron (src/util/serverlist/delivery.ts).
    // Null once a vote is delivered, given up on, or has nowhere to go.
    votifierRetryAt: integer('votifierRetryAt', { mode: 'timestamp_ms' }),
    votifierAttempts: integer('votifierAttempts').default(0).notNull(),
    // Why the last attempt failed, for the owner.
    votifierFailure: text('votifierFailure').$type<VotifierFailure>(),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (t) => [
    index('serverVotes_server_created_idx').on(t.serverId, t.createdAt),
    index('serverVotes_username_idx').on(t.username),
    // Partial, so the cron reads only the rows it has work for.
    index('serverVotes_retry_idx')
      .on(t.votifierRetryAt)
      .where(sql`"votifierRetryAt" IS NOT NULL`),
    index('serverVotes_ip_idx')
      .on(t.createdAt)
      .where(sql`"ip" IS NOT NULL`),
  ]
);

export type ServerVote = typeof serverVotes.$inferSelect;

// -------------------- Server Reports --------------------
export const serverReports = sqliteTable(
  'serverReports',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    serverId: integer('serverId')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    details: text('details'),
    reporterId: text('reporterId').references(() => users.id, {
      onDelete: 'set null',
    }),
    ip: text('ip'),
    resolved: integer('resolved', { mode: 'boolean' }).default(false).notNull(),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (t) => [
    index('serverReports_server_idx').on(t.serverId),
    index('serverReports_resolved_idx').on(t.resolved),
  ]
);

export type ServerReport = typeof serverReports.$inferSelect;

// -------------------- Birdflop node IP cache --------------------
// Single-row cache (id = 1) of the panel's public node/allocation IPs so
// Birdflop-hosted detection doesn't hit the panel API on every check.
// Server-side only; never returned by any loader or endpoint.
export const birdflopIpCache = sqliteTable('birdflopIpCache', {
  id: integer('id').primaryKey(),
  ips: text('ips', { mode: 'json' })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`),
  fetchedAt: integer('fetchedAt', { mode: 'timestamp_ms' }).notNull(),
});

// -------------------- ServersPulse links --------------------
// A listing's opt-in link to its ServersPulse Discover entry
// (src/util/serverlist/serverspulse.ts). Ownership is proven on the
// ServersPulse side: the owner generates a single-use link code in their
// dashboard and our backend redeems it — the claim response IS the
// verification. `listingRef` is the join key (issued once, never
// reassigned); the slug is stored for display/deep links only, since slugs
// are released on unpublish and can later resolve to a different server.
// `linkToken` is the per-link secret for the /links/self state endpoint —
// server-side only, never selected into a loader payload. `lastPayload`
// caches the last good API response (written by the background poller) so a
// ServersPulse outage degrades to slightly stale data instead of an empty
// panel. Self-reported data: display only, never a ranking input.
export const serverspulseLinks = sqliteTable(
  'serverspulseLinks',
  {
    serverId: integer('serverId')
      .primaryKey()
      .references(() => servers.id, { onDelete: 'cascade' }),
    // 32-hex ref from the claim response; one Discover listing backs at most
    // one server here.
    listingRef: text('listingRef').notNull().unique(),
    // SECRET. Nulled when the owner revokes the link on their side.
    linkToken: text('linkToken'),
    consumerName: text('consumerName').notNull(),
    // Display only — never a join key.
    slug: text('slug'),
    linkStatus: text('linkStatus')
      .$type<ServersPulseLinkStatus>()
      .notNull()
      .default('active'),
    linkedAt: integer('linkedAt', { mode: 'timestamp_ms' }).notNull(),
    // Last poll attempt (bounds retry frequency) vs last successful payload
    // (bounds how long stale data may keep rendering) vs last /links/self
    // state resolution (throttled — never every poll cycle).
    lastCheckedAt: integer('lastCheckedAt', { mode: 'timestamp_ms' }),
    lastSuccessAt: integer('lastSuccessAt', { mode: 'timestamp_ms' }),
    lastStateCheckAt: integer('lastStateCheckAt', { mode: 'timestamp_ms' }),
    lastPayload: text('lastPayload', {
      mode: 'json',
    }).$type<ServersPulseListing>(),
    lastError: text('lastError'),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updatedAt', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('serverspulseLinks_status_idx').on(t.linkStatus)]
);

export type ServersPulseLink = typeof serverspulseLinks.$inferSelect;

// -------------------- Plugin directory --------------------
export const repoPlugins = sqliteTable(
  'repoPlugins',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ownerId: text('ownerId').references(() => users.id, {
      onDelete: 'set null',
    }),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    summary: text('summary').notNull(),
    // Markdown, rendered by components/PluginRepo/Markdown.
    body: text('body').notNull(),
    categories: text('categories', { mode: 'json' })
      .$type<Category[]>()
      .notNull(),
    license: text('license').$type<License>().notNull(),
    links: text('links', { mode: 'json' }).$type<PluginLinks>().notNull(),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' }).notNull(),
    // When the newest version came out. Editing the page doesn't count.
    updatedAt: integer('updatedAt', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('repoPlugins_owner_idx').on(t.ownerId)]
);

export const repoPluginVersions = sqliteTable(
  'repoPluginVersions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    pluginId: integer('pluginId')
      .notNull()
      .references(() => repoPlugins.id, { onDelete: 'cascade' }),
    number: text('number').notNull(),
    channel: text('channel').$type<Channel>().notNull(),
    gameVersions: text('gameVersions', { mode: 'json' })
      .$type<GameVersion[]>()
      .notNull(),
    platforms: text('platforms', { mode: 'json' })
      .$type<Platform[]>()
      .notNull(),
    // Expected to run on Minecraft versions newer than the listed ones.
    forwardCompatible: integer('forwardCompatible', { mode: 'boolean' })
      .default(false)
      .notNull(),
    // One change per line.
    changes: text('changes').notNull(),
    // Plugin names, as the jar lists them.
    requires: text('requires', { mode: 'json' }).$type<string[]>().notNull(),
    optional: text('optional', { mode: 'json' }).$type<string[]>().notNull(),
    fileName: text('fileName').notNull(),
    // The jar in the UPLOADS bucket (src/util/pluginRepo/storage.ts).
    fileId: text('fileId').notNull().unique(),
    size: integer('size').notNull(),
    sha512: text('sha512').notNull(),
    downloads: integer('downloads').default(0).notNull(),
    createdAt: integer('createdAt', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [uniqueIndex('repoPluginVersions_number_idx').on(t.pluginId, t.number)]
);
