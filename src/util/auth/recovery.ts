import { and, eq, exists, gt, isNull, lte, notExists } from 'drizzle-orm';
import {
  accounts,
  discordRecoveries as requests,
  sessions,
  users,
  type AppDatabase,
} from '../db';

const reviewWindow = 24 * 60 * 60 * 1000;
const approvalWindow = 30 * 60 * 1000;
const recoveryPage = '/account-recovery/';

interface DiscordIdentity {
  id: string;
  email?: string | null;
  verified?: boolean;
}

// Called only with the profile returned by Discord during OAuth.
export async function checkDiscordSignIn(
  db: AppDatabase,
  identity: DiscordIdentity,
  admins: string[]
): Promise<true | string> {
  const discordId = identity.id;
  const linked = await db
    .select({ id: accounts.userId })
    .from(accounts)
    .where(
      and(
        eq(accounts.provider, 'discord'),
        eq(accounts.providerAccountId, discordId)
      )
    )
    .get();
  if (linked || !identity.email) return true;

  const email = identity.email.toLowerCase();
  const owner = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .get();
  if (!owner) return true;
  if (identity.verified !== true) return recoveryPage + '?verify=1';
  if (!admins.length || admins.includes(owner.id)) return recoveryPage;

  const links = await db
    .select({ id: accounts.providerAccountId })
    .from(accounts)
    .where(and(eq(accounts.userId, owner.id), eq(accounts.provider, 'discord')))
    .limit(2);
  if (links.length !== 1) return recoveryPage;

  const now = Date.now();
  const originalDiscordId = links[0].id;
  const request = await db
    .select()
    .from(requests)
    .where(eq(requests.userId, owner.id))
    .get();
  if (!request || request.expires <= now) {
    const pending = {
      userId: owner.id,
      requestId: crypto.randomUUID(),
      originalDiscordId,
      newDiscordId: discordId,
      expires: now + reviewWindow,
      approvedBy: null,
    };
    await db
      .insert(requests)
      .values(pending)
      .onConflictDoUpdate({
        target: requests.userId,
        set: pending,
        setWhere: lte(requests.expires, now),
      });
    return recoveryPage;
  }

  if (
    !request.approvedBy ||
    !admins.includes(request.approvedBy) ||
    request.newDiscordId !== discordId ||
    request.originalDiscordId !== originalDiscordId
  ) {
    return recoveryPage;
  }

  // Recheck the approval and both identities inside D1's atomic batch.
  const approved = db
    .select({ id: requests.userId })
    .from(requests)
    .innerJoin(users, eq(requests.userId, users.id))
    .where(
      and(
        eq(requests.requestId, request.requestId),
        eq(requests.userId, owner.id),
        eq(requests.approvedBy, request.approvedBy),
        gt(requests.expires, Date.now()),
        eq(requests.originalDiscordId, originalDiscordId),
        eq(requests.newDiscordId, discordId),
        eq(users.email, email)
      )
    );
  const discordLink = (id: string) =>
    db
      .select({ id: accounts.userId })
      .from(accounts)
      .where(
        and(
          eq(accounts.provider, 'discord'),
          eq(accounts.providerAccountId, id)
        )
      );
  const previous = db
    .select({ id: accounts.userId })
    .from(accounts)
    .where(
      and(
        eq(accounts.provider, 'discord'),
        eq(accounts.providerAccountId, originalDiscordId),
        eq(accounts.userId, owner.id)
      )
    );
  const eligible = and(
    exists(approved),
    exists(previous),
    notExists(discordLink(discordId))
  );
  const [, changed] = await db.batch([
    db.delete(sessions).where(and(eq(sessions.userId, owner.id), eligible)),
    db
      .update(accounts)
      .set({
        providerAccountId: discordId,
        refresh_token: null,
        access_token: null,
        expires_at: null,
        token_type: null,
        scope: null,
        id_token: null,
        session_state: null,
      })
      .where(
        and(
          eq(accounts.userId, owner.id),
          eq(accounts.provider, 'discord'),
          eq(accounts.providerAccountId, originalDiscordId),
          eligible
        )
      )
      .returning({ id: accounts.userId }),
    db.delete(requests).where(eq(requests.requestId, request.requestId)),
  ]);
  if (!changed.length) return recoveryPage;
  console.info(
    'Discord recovery completed',
    request.requestId,
    request.approvedBy
  );
  return true;
}

export async function reviewRecovery(
  db: AppDatabase,
  admins: string[],
  reviewer: string,
  requestId: string,
  decision: 'approve' | 'deny'
) {
  if (!admins.includes(reviewer)) return false;
  const request = await db
    .select()
    .from(requests)
    .where(eq(requests.requestId, requestId))
    .get();
  if (!request || admins.includes(request.userId)) return false;
  const active = and(
    eq(requests.requestId, requestId),
    gt(requests.expires, Date.now())
  );
  if (decision === 'deny') {
    const result = await db
      .delete(requests)
      .where(active)
      .returning({ id: requests.requestId });
    return result.length === 1;
  }
  if (decision !== 'approve') return false;
  const result = await db
    .update(requests)
    .set({
      approvedBy: reviewer,
      expires: Math.min(request.expires, Date.now() + approvalWindow),
    })
    .where(and(active, isNull(requests.approvedBy)))
    .returning({ id: requests.requestId });
  return result.length === 1;
}
