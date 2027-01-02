import type { Session } from '@auth/qwik';
import { server$, type RequestEventBase } from '@qwik.dev/router';
import { desc, gt, isNotNull } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import { adminIds } from '../auth/admin';
import { reviewRecovery } from '../auth/recovery';
import { discordRecoveries as requests, getDB } from '../db';

/** Recovery requests that haven't expired, newest first. */
export async function getRecoveries(event: RequestEventBase) {
  if (!checkAdmin(event)) return [];
  event.headers.set('Cache-Control', 'private, no-store');
  return getDB()
    .select({
      requestId: requests.requestId,
      originalDiscordId: requests.originalDiscordId,
      newDiscordId: requests.newDiscordId,
      expires: requests.expires,
      approved: isNotNull(requests.approvedBy).mapWith(Boolean),
    })
    .from(requests)
    .where(gt(requests.expires, Date.now()))
    .orderBy(desc(requests.expires));
}

export const listRecoveries = server$(async function () {
  return getRecoveries(this);
});

export const decideRecovery = server$(async function (
  requestId: string,
  decision: 'approve' | 'deny'
) {
  const reviewer = (this.sharedMap.get('session') as Session | undefined)?.user
    ?.id;
  if (
    !reviewer ||
    !checkAdmin(this) ||
    this.request.method !== 'POST' ||
    this.request.headers.get('origin') !== this.url.origin
  ) {
    return false;
  }
  if (typeof requestId !== 'string' || requestId.length !== 36) return false;
  return reviewRecovery(
    getDB(),
    adminIds(this.env),
    reviewer,
    requestId,
    decision
  );
});
