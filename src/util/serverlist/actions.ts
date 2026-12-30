// Server$ mutations for the server list feature.

import { server$ } from '@qwik.dev/router';
import { and, desc, eq, gte, isNull, ne, or, sql } from 'drizzle-orm';
import {
  getDB,
  serverInvites,
  serverManagers,
  servers,
  serverVotes,
  serverReports,
  serverspulseLinks,
} from '~/util/db';
import { checkAdmin } from '~/routes/layout';
import {
  changedFields,
  toFormInput,
  validateServerInput,
  isValidHost,
  isValidMcUsername,
  parsePort,
  isServerSoftware,
  sanitizeServerPlugins,
  slugify,
  type ServerFormInput,
} from './validation';
import { verifyTurnstile } from './turnstile';
import { fail, getServerAccess } from './access';
import { detectBirdflopHosted } from './birdflop';
import { claimCode, claimDnsName, hasClaimProof } from './claim';
import { nextRetryAt, recordDelivery, sendVote } from './delivery';
import { atListingLimit, LISTING_LIMIT_ERROR, noVotifier } from './managers';
import { moveSlugQueries, uniqueSlug } from './slugs';
import { deleteUpload } from './uploads';
import {
  claimServersPulseLink,
  isValidServersPulseLinkCode,
  normalizeServersPulseLinkCode,
} from './serverspulse';
import {
  CLAIM_COOLDOWN_MS,
  REPORT_COOLDOWN_MS,
  SERVERSPULSE_ACTION_COOLDOWN_MS,
  SERVERSPULSE_CONSUMER_NAME,
  TEST_VOTE_COOLDOWN_MS,
  VOTE_COOLDOWN_MS,
  VOTIFIER_ERRORS,
} from './constants';
import { Session } from '@auth/qwik';

function getClientIp(headers: Headers): string | null {
  return (
    headers.get('CF-Connecting-IP') ||
    headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    null
  );
}

export const createServer = server$(async function (input: ServerFormInput) {
  const session = this.sharedMap.get('session') as Session | undefined;
  const db = getDB();
  if (!session?.user?.id || !db)
    return {
      success: false as const,
      errors: ['You must be logged in to add a server.'],
    };

  const validation = validateServerInput(input);
  if (!validation.valid || !validation.data)
    return { success: false as const, errors: validation.errors };

  if (await atListingLimit(db, session.user.id))
    return { success: false as const, errors: [LISTING_LIMIT_ERROR] };

  const data = validation.data;
  const slug = await uniqueSlug(db, slugify(data.name));
  // Auto-tag listings whose address resolves to a Birdflop node (null =
  // detection unavailable, leave the column at its default).
  const birdflopHosted = await detectBirdflopHosted(db, this.env, data);

  try {
    // Timestamps are set explicitly: the column's CURRENT_TIMESTAMP default
    // stores a text datetime in SQLite, which breaks numeric comparisons
    // against Date bindings (text always sorts above numbers).
    const now = new Date();
    const inserted = await db
      .insert(servers)
      .values({
        ...data,
        slug,
        ownerId: session.user.id,
        createdAt: now,
        updatedAt: now,
        ...(birdflopHosted === null
          ? {}
          : { birdflopHosted, birdflopCheckedAt: now }),
      })
      .returning()
      .get();
    return { success: true as const, slug: inserted.slug, id: inserted.id };
  } catch (err) {
    console.error('Error creating server:', err);
    return {
      success: false as const,
      errors: ['Failed to create the listing. Please try again.'],
    };
  }
});

/**
 * Save what changed on a listing. Fields left out keep their value, so two
 * people editing at once don't undo each other's work, and a manager's form
 * never has to carry the Votifier token they aren't shown.
 */
export const updateServer = server$(async function (
  id: number,
  changes: ServerFormInput
) {
  const access = await getServerAccess(this, id);
  if ('error' in access)
    return { success: false as const, errors: [access.error] };
  const { db, server: existing } = access;

  const validation = validateServerInput(
    { ...toFormInput(existing), ...changes },
    existing.bannerUrl
  );
  if (!validation.valid || !validation.data)
    return { success: false as const, errors: validation.errors };

  const data = validation.data;
  // Keep the slug stable if the name is unchanged; otherwise re-derive uniquely.
  const slug =
    data.name === existing.name
      ? existing.slug
      : await uniqueSlug(db, slugify(data.name), id);

  // Re-run Birdflop detection on every edit so the badge can't be kept by
  // pointing the listing elsewhere after being tagged (null = keep existing).
  const birdflopHosted = await detectBirdflopHosted(db, this.env, data);

  try {
    const update = db
      .update(servers)
      .set({
        // Only the columns that change: the checks above take a moment, and
        // someone else may have saved in the meantime.
        ...changedFields(data, existing),
        slug,
        updatedAt: new Date(),
        ...(birdflopHosted === null
          ? {}
          : { birdflopHosted, birdflopCheckedAt: new Date() }),
      })
      .where(eq(servers.id, id));
    if (slug === existing.slug) await update;
    else
      await db.batch([update, ...moveSlugQueries(db, id, existing.slug, slug)]);
  } catch (err) {
    console.error('Error updating server:', err);
    return {
      success: false as const,
      errors: ['Failed to update the listing.'],
    };
  }
  if (data.bannerUrl !== existing.bannerUrl)
    await deleteUpload(this, existing.bannerUrl);
  return { success: true as const, slug, id };
});

export const deleteServer = server$(async function (id: number) {
  const access = await getServerAccess(this, id, 'owner');
  if ('error' in access) return fail(access.error);
  const { db, server } = access;
  try {
    await db.delete(servers).where(eq(servers.id, server.id));
  } catch (err) {
    console.error('Error deleting server:', err);
    return fail('Failed to delete the listing.');
  }
  await deleteUpload(this, server.bannerUrl);
  return { success: true as const };
});

// Per-isolate and best-effort: each claim check makes a DNS query and a ping.
const lastClaimCheck = new Map<string, number>();

/** What the caller must publish to prove they run an unclaimed server. */
export const getClaimProof = server$(async function (serverId: number) {
  const session = this.sharedMap.get('session') as Session | undefined;
  const db = getDB();
  if (!session?.user?.id || !db)
    return { success: false as const, error: 'You must be logged in.' };
  const secret = this.env.get('AUTH_SECRET');
  if (!secret)
    return { success: false as const, error: 'Claiming is unavailable.' };
  // Types don't survive the server$ boundary, so check before using them.
  const server = Number.isInteger(serverId)
    ? await db.select().from(servers).where(eq(servers.id, serverId)).get()
    : undefined;
  if (!server || server.ownerId)
    return {
      success: false as const,
      error: 'This listing is not up for claiming.',
    };
  return {
    success: true as const,
    code: await claimCode(secret, serverId, session.user.id),
    dnsName: claimDnsName(server),
  };
});

/** Hand an unclaimed listing to the caller once their proof is live. */
export const claimServer = server$(async function (serverId: number) {
  const session = this.sharedMap.get('session') as Session | undefined;
  const db = getDB();
  if (!session?.user?.id || !db)
    return { success: false as const, error: 'You must be logged in.' };
  const userId = session.user.id;
  const secret = this.env.get('AUTH_SECRET');
  if (!secret)
    return { success: false as const, error: 'Claiming is unavailable.' };

  const now = Date.now();
  if (now - (lastClaimCheck.get(userId) ?? 0) < CLAIM_COOLDOWN_MS)
    return {
      success: false as const,
      error: 'Please wait a few seconds between checks.',
    };
  lastClaimCheck.set(userId, now);

  const server = Number.isInteger(serverId)
    ? await db.select().from(servers).where(eq(servers.id, serverId)).get()
    : undefined;
  if (!server || server.ownerId)
    return {
      success: false as const,
      error: 'This listing is not up for claiming.',
    };
  if (await atListingLimit(db, userId))
    return { success: false as const, error: LISTING_LIMIT_ERROR };

  if (!(await hasClaimProof(server, await claimCode(secret, serverId, userId))))
    return {
      success: false as const,
      error:
        "We couldn't find your code in the DNS record or the MOTD. New DNS records can take a few minutes.",
    };

  // Whoever runs the server decides who else manages its listing, so anyone
  // a previous owner let in goes first.
  const [, , [claimed]] = await db.batch([
    db.delete(serverManagers).where(eq(serverManagers.serverId, serverId)),
    db.delete(serverInvites).where(eq(serverInvites.serverId, serverId)),
    // Still unowned, and still at the address that was just checked.
    db
      .update(servers)
      .set({ ownerId: userId, ...noVotifier, updatedAt: new Date() })
      .where(
        and(
          eq(servers.id, serverId),
          isNull(servers.ownerId),
          eq(servers.updatedAt, server.updatedAt)
        )
      )
      .returning({ slug: servers.slug }),
  ]);
  if (!claimed)
    return {
      success: false as const,
      error: 'The listing changed while we were checking. Please try again.',
    };
  return { success: true as const, slug: claimed.slug };
});

export interface VoteResult {
  success: boolean;
  error?: string;
  delivered?: boolean;
  /** The server didn't take the reward; it will be retried. */
  queued?: boolean;
  monthlyVotes?: number;
  /** Unix ms timestamp when the cooldown expires (only set on cooldown errors). */
  nextVoteAt?: number;
}

export const voteForServer = server$(async function (
  serverId: number,
  username: string,
  captchaToken: string
): Promise<VoteResult> {
  const db = getDB();
  if (!db) return { success: false, error: 'Database unavailable.' };

  // Types don't survive the server$ boundary, so check before using them.
  if (!Number.isInteger(serverId))
    return { success: false, error: 'Server not found.' };
  if (typeof username !== 'string')
    return { success: false, error: 'Enter a valid Minecraft username.' };
  const cleanUsername = username.trim();
  if (!isValidMcUsername(cleanUsername))
    return { success: false, error: 'Enter a valid Minecraft username.' };

  const ip = getClientIp(this.request.headers);

  // CAPTCHA.
  const captcha = await verifyTurnstile(
    typeof captchaToken === 'string' ? captchaToken : null,
    this.env.get('TURNSTILE_SECRET'),
    ip ?? undefined
  );
  if (!captcha.success)
    return { success: false, error: captcha.error ?? 'CAPTCHA failed.' };

  const target = await db
    .select()
    .from(servers)
    .where(eq(servers.id, serverId))
    .get();
  if (!target) return { success: false, error: 'Server not found.' };

  // Record the vote first, atomically guarded by the 24h cooldown (by
  // username OR ip for this server), and only then deliver the reward: a
  // check-then-insert would let parallel requests each pass the check and
  // each trigger a Votifier reward. Usernames compare case-insensitively
  // (Minecraft names are). createdAt is an explicit epoch-ms integer: the
  // CURRENT_TIMESTAMP column default stores a text datetime, which would
  // break these numeric comparisons (text always sorts above numbers).
  const now = Date.now();
  const cutoff = now - VOTE_COOLDOWN_MS;
  const lowerName = cleanUsername.toLowerCase();
  // Queued for a retry from the start: if this request is cut short, say by a
  // closed tab, the cron still delivers the reward.
  const attempts = target.votifierHost && target.votifierToken ? 1 : 0;
  const retryAt = attempts ? nextRetryAt(attempts, now)!.getTime() : null;
  let voteId: number | undefined;
  try {
    const inserted = await db.get<{ id: number }>(sql`
      INSERT INTO "serverVotes" ("serverId", "username", "ip", "votifierDelivered", "votifierAttempts", "votifierRetryAt", "createdAt")
      SELECT ${serverId}, ${cleanUsername}, ${ip}, 0, ${attempts}, ${retryAt}, ${now}
      WHERE NOT EXISTS (
        SELECT 1 FROM "serverVotes"
        WHERE "serverId" = ${serverId}
          AND "createdAt" >= ${cutoff}
          AND (lower("username") = ${lowerName} OR "ip" = ${ip})
      )
      RETURNING "id"`);
    voteId = inserted?.id;
  } catch (err) {
    console.error('Error recording vote:', err);
    return { success: false, error: 'Failed to record your vote.' };
  }

  if (voteId === undefined) {
    const recent = await db
      .select({ createdAt: serverVotes.createdAt })
      .from(serverVotes)
      .where(
        and(
          eq(serverVotes.serverId, serverId),
          gte(serverVotes.createdAt, new Date(cutoff)),
          ip
            ? or(
                sql`lower(${serverVotes.username}) = ${lowerName}`,
                eq(serverVotes.ip, ip)
              )
            : sql`lower(${serverVotes.username}) = ${lowerName}`
        )
      )
      .orderBy(desc(serverVotes.createdAt))
      .get();
    return {
      success: false,
      error: 'You have already voted for this server in the last 24 hours.',
      nextVoteAt: recent
        ? new Date(recent.createdAt).getTime() + VOTE_COOLDOWN_MS
        : now + VOTE_COOLDOWN_MS,
    };
  }

  // Attempt Votifier delivery (best-effort; the vote counts either way).
  const delivery = await sendVote(target, {
    username: cleanUsername,
    address: ip,
    timestamp: now,
  });
  if (delivery) {
    // Voters are anonymous, so the raw error (which can echo the target's
    // address or banner) stays in the logs.
    if (!delivery.delivered)
      console.error(
        `Votifier delivery failed for server ${serverId}:`,
        delivery.error
      );
    await recordDelivery(db, voteId, delivery);
  }

  const monthStart = Date.UTC(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth(),
    1
  );
  const countRow = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(serverVotes)
    .where(
      and(
        eq(serverVotes.serverId, serverId),
        gte(serverVotes.createdAt, new Date(monthStart))
      )
    )
    .get();

  return {
    success: true,
    delivered: !!delivery && delivery.delivered,
    queued: !!delivery && !delivery.delivered,
    monthlyVotes: Number(countRow?.count ?? 0),
  };
});

export const reportServer = server$(async function (
  serverId: number,
  reason: string,
  details: string
) {
  const db = getDB();
  if (!db) return { success: false as const, error: 'Database unavailable.' };

  // Types don't survive the server$ boundary, so check before using them.
  if (!Number.isInteger(serverId))
    return { success: false as const, error: 'Server not found.' };
  if (typeof reason !== 'string')
    return { success: false as const, error: 'A reason is required.' };
  const cleanReason = reason.trim();
  if (!cleanReason)
    return { success: false as const, error: 'A reason is required.' };
  if (cleanReason.length > 100)
    return { success: false as const, error: 'Reason is too long.' };

  const session = this.sharedMap.get('session') as Session | undefined;
  const ip = getClientIp(this.request.headers);

  // One report per server per user/IP per cooldown window, to bound spam.
  const identity = [];
  if (ip) identity.push(eq(serverReports.ip, ip));
  if (session?.user?.id)
    identity.push(eq(serverReports.reporterId, session.user.id));
  if (identity.length > 0) {
    const cutoff = new Date(Date.now() - REPORT_COOLDOWN_MS);
    const recent = await db
      .select({ id: serverReports.id })
      .from(serverReports)
      .where(
        and(
          eq(serverReports.serverId, serverId),
          gte(serverReports.createdAt, cutoff),
          or(...identity)
        )
      )
      .get();
    if (recent)
      return {
        success: false as const,
        error: 'You have already reported this server recently.',
      };
  }

  try {
    await db.insert(serverReports).values({
      serverId,
      reason: cleanReason,
      details:
        typeof details === 'string'
          ? details.trim().slice(0, 1000) || null
          : null,
      reporterId: session?.user?.id ?? null,
      ip,
      createdAt: new Date(),
    });
    return { success: true as const };
  } catch (err) {
    console.error('Error filing report:', err);
    return { success: false as const, error: 'Failed to submit the report.' };
  }
});

// Columns an owner may write through this generic action. Everything else on
// the row is either identity (id/ownerId/slug), admin-granted (verified,
// featured), or server-derived (birdflopHosted) — allowing those here would
// let any logged-in client grant itself a badge, since server$ endpoints are
// callable directly from the browser. Form-driven fields (name, hosts, tags,
// rgbPreset, ...) go through updateServer instead, which validates them.
type OwnerWritableServerData = Partial<
  Pick<typeof servers.$inferInsert, 'plugins' | 'software'>
>;

// Mirrors setUserData's shape (a bag of optional fields on a single call) so
// callers can update whichever server-list columns they have on hand without
// a dedicated action per field.
export const updateServerListData = server$(async function (
  serverId: number,
  data: OwnerWritableServerData
) {
  const access = await getServerAccess(this, serverId);
  if ('error' in access) return fail(access.error);
  const { db } = access;

  // Types don't survive the network boundary, so re-pick and validate at
  // runtime (stored plugins are rendered as links on the public page).
  const set: OwnerWritableServerData = {};
  if (data && typeof data === 'object' && 'plugins' in data) {
    const plugins = sanitizeServerPlugins(data.plugins);
    if ('error' in plugins)
      return { success: false as const, error: plugins.error };
    set.plugins = plugins.plugins;
  }
  if (data && typeof data === 'object' && 'software' in data) {
    if (!isServerSoftware(data.software))
      return { success: false as const, error: 'Invalid server software' };
    set.software = data.software;
  }
  if (Object.keys(set).length === 0)
    return { success: false as const, error: 'Nothing to update' };

  const updated = await db
    .update(servers)
    .set({ ...set, updatedAt: new Date() })
    .where(eq(servers.id, serverId))
    .returning()
    .get();

  return { success: true as const, slug: updated.slug, id: updated.id };
});

export const setServerVerified = server$(async function (
  serverId: number,
  verified: boolean
) {
  if (!checkAdmin(this)) return fail('Unauthorized');
  await getDB()
    .update(servers)
    .set({ verified, updatedAt: new Date() })
    .where(eq(servers.id, serverId));
  return { success: true as const };
});

/**
 * Sponsor a listing for a number of days from now, or without an end date for
 * null. 0 ends it.
 */
export const setServerSponsored = server$(async function (
  serverId: number,
  days: number | null
) {
  if (!checkAdmin(this)) return fail('Unauthorized');
  if (days !== null && (!Number.isInteger(days) || days < 0 || days > 366))
    return fail('Choose up to a year.');
  const featuredUntil = days
    ? new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    : null;
  await getDB()
    .update(servers)
    .set({ featured: days !== 0, featuredUntil, updatedAt: new Date() })
    .where(eq(servers.id, serverId));
  return { success: true as const, featuredUntil };
});

// Per-isolate cooldown; best-effort (Workers isolates don't share memory),
// enough to keep a client from hammering arbitrary host:port pairs.
const lastTestVote = new Map<string, number>();

/**
 * Send a test Votifier v2 vote to the given settings. The saved token stands in
 * for a missing one, since managers can test it but aren't shown it.
 */
export const testVote = server$(async function (data: {
  serverId?: number;
  votifierHost?: string;
  votifierPort?: number | string | null;
  votifierToken?: string;
  javaHost?: string;
}) {
  const session = this.sharedMap.get('session') as Session | undefined;
  if (!session?.user?.id) return fail('You must be logged in.');

  // A new listing has nothing saved yet. Any other id must check out.
  const access =
    data?.serverId === undefined
      ? null
      : await getServerAccess(this, data.serverId);
  if (access && 'error' in access) return fail(access.error);
  const saved = access?.server;

  const host =
    typeof data?.votifierHost === 'string' ? data.votifierHost.trim() : '';
  const token =
    (typeof data?.votifierToken === 'string' && data.votifierToken.trim()) ||
    saved?.votifierToken;
  if (!host || !token)
    return fail(
      'No Votifier host or token provided. Fill in Votifier host and token first.'
    );
  // Same rules as the listing form, so this can't be pointed anywhere a
  // saved listing couldn't.
  if (!isValidHost(host))
    return fail('Votifier host is not a valid hostname or IP.');
  const port = parsePort(data?.votifierPort ?? null);
  if (port === undefined)
    return fail('Votifier port must be a number between 1 and 65535.');

  const now = Date.now();
  const last = lastTestVote.get(session.user.id) ?? 0;
  if (now - last < TEST_VOTE_COOLDOWN_MS)
    return fail('Please wait a few seconds between test votes.');
  lastTestVote.set(session.user.id, now);

  const result = await sendVote(
    { votifierHost: host, votifierPort: port, votifierToken: token },
    {
      username: session.user.name ?? session.user.id,
      address:
        (typeof data?.javaHost === 'string' && data.javaHost.trim()) ||
        saved?.javaHost ||
        host,
      timestamp: now,
    }
  );
  if (result && result.delivered) return { success: true as const };
  // The raw error can echo whatever the remote end sent back; keep it in
  // the logs and give the owner a generic, actionable message.
  if (result) console.error(`Test vote to ${host} failed:`, result.error);
  return fail(VOTIFIER_ERRORS[(result && result.reason) || 'internal']);
});

// Per-isolate cooldown for ServersPulse link/verify calls; best-effort like
// lastTestVote above, enough to keep one client from burning the shared
// per-IP rate limit on the ServersPulse API.
const lastServersPulseAction = new Map<string, number>();

function serversPulseOnCooldown(userId: string): boolean {
  const now = Date.now();
  const last = lastServersPulseAction.get(userId) ?? 0;
  if (now - last < SERVERSPULSE_ACTION_COOLDOWN_MS) return true;
  lastServersPulseAction.set(userId, now);
  return false;
}

/**
 * Link a listing to its ServersPulse Discover entry by redeeming a
 * single-use link code the owner generated in their ServersPulse dashboard
 * (Discovery → Connected sites). The claim response IS the ownership proof —
 * a typed-in slug is never accepted as a claim. The secret linkToken from
 * the response stays server-side; this action returns only display fields.
 */
export const linkServersPulse = server$(async function (
  serverId: number,
  codeInput: string
) {
  const access = await getServerAccess(this, serverId);
  if ('error' in access) return fail(access.error);
  const { db, userId } = access;

  const code = normalizeServersPulseLinkCode(codeInput);
  if (!isValidServersPulseLinkCode(code))
    return {
      success: false as const,
      error:
        'That does not look like a ServersPulse link code (splink_…). Generate one in your ServersPulse dashboard under Discovery → Connected sites.',
    };

  if (serversPulseOnCooldown(userId))
    return {
      success: false as const,
      error: 'Please wait a few seconds between ServersPulse requests.',
    };

  const result = await claimServersPulseLink(code, SERVERSPULSE_CONSUMER_NAME);
  if (!result.ok) return { success: false as const, error: result.error };
  const { claim } = result;

  // A ServersPulse listing can back at most one server here — the ref is
  // the identity, so relinking the same listing under a second server is
  // rejected even though the claim itself succeeded upstream.
  const claimed = await db
    .select({ serverId: serverspulseLinks.serverId })
    .from(serverspulseLinks)
    .where(
      and(
        eq(serverspulseLinks.listingRef, claim.listingRef),
        ne(serverspulseLinks.serverId, serverId)
      )
    )
    .get();
  if (claimed)
    return {
      success: false as const,
      error:
        'That ServersPulse listing is already linked to another server here. Unlink it there first, then generate a new code (this one has now been used).',
    };

  const now = new Date();
  try {
    // Relinking always replaces the previous link wholesale — a new claim is
    // never trusted on the old one's back.
    await db
      .insert(serverspulseLinks)
      .values({
        serverId,
        listingRef: claim.listingRef,
        linkToken: claim.linkToken,
        consumerName: claim.consumer || SERVERSPULSE_CONSUMER_NAME,
        slug: claim.listing?.slug ?? null,
        linkStatus: claim.status === 'active' ? 'active' : 'unpublished',
        linkedAt: now,
        // The claim response already carries the listing when active — seed
        // the cache so stats appear without waiting for the next poll.
        lastPayload: claim.listing ?? null,
        lastCheckedAt: claim.listing ? now : null,
        lastSuccessAt: claim.listing ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: serverspulseLinks.serverId,
        set: {
          listingRef: claim.listingRef,
          linkToken: claim.linkToken,
          consumerName: claim.consumer || SERVERSPULSE_CONSUMER_NAME,
          slug: claim.listing?.slug ?? null,
          linkStatus: claim.status === 'active' ? 'active' : 'unpublished',
          linkedAt: now,
          lastPayload: claim.listing ?? null,
          lastCheckedAt: claim.listing ? now : null,
          lastSuccessAt: claim.listing ? now : null,
          lastStateCheckAt: null,
          lastError: null,
          updatedAt: now,
        },
      });
  } catch (err) {
    console.error('Error storing ServersPulse link:', err);
    return { success: false as const, error: 'Failed to store the link.' };
  }

  return {
    success: true as const,
    status:
      claim.status === 'active'
        ? ('active' as const)
        : ('unpublished' as const),
    slug: claim.listing?.slug ?? null,
    name: claim.listing?.name ?? null,
  };
});

export const unlinkServersPulse = server$(async function (serverId: number) {
  const access = await getServerAccess(this, serverId);
  if ('error' in access) return fail(access.error);

  try {
    await access.db
      .delete(serverspulseLinks)
      .where(eq(serverspulseLinks.serverId, serverId));
    return { success: true as const };
  } catch (err) {
    console.error('Error removing ServersPulse link:', err);
    return { success: false as const, error: 'Failed to remove the link.' };
  }
});
