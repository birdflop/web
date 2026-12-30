// A listing's slug follows its name. The ones it gives up keep working: they
// stay reserved for the listing and redirect to where it is now.

import type { RequestEventLoader } from '@qwik.dev/router';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import { servers, serverSlugs, type AppDatabase } from '~/util/db';
import { LIMITS, RESERVED_SLUGS } from './constants';

/**
 * The first free slug out of `base`, `base-2`, `base-3`, ... One that another
 * listing used to have counts as taken, or its old links would lead here.
 */
export async function uniqueSlug(
  db: AppDatabase,
  base: string,
  serverId?: number
): Promise<string> {
  const root = base || 'server';
  for (let suffix = 1; ; suffix++) {
    const candidate = suffix === 1 ? root : `${root}-${suffix}`;
    // Would shadow a static /serverlist/ route.
    if (RESERVED_SLUGS.includes(candidate)) continue;
    const holders = await db
      .select({ id: servers.id })
      .from(servers)
      .where(eq(servers.slug, candidate))
      .union(
        db
          .select({ id: serverSlugs.serverId })
          .from(serverSlugs)
          .where(eq(serverSlugs.slug, candidate))
      )
      .all();
    if (holders.every(({ id }) => id === serverId)) return candidate;
  }
}

/** Queries that keep `from` working after a listing moves to `to`. */
export function moveSlugQueries(
  db: AppDatabase,
  serverId: number,
  from: string,
  to: string
) {
  const createdAt = new Date();
  return [
    db
      .insert(serverSlugs)
      .values({ slug: from, serverId, createdAt })
      .onConflictDoUpdate({
        target: serverSlugs.slug,
        set: { serverId, createdAt },
      }),
    // Back in use, when a listing returns to an earlier name.
    db.delete(serverSlugs).where(eq(serverSlugs.slug, to)),
    db
      .delete(serverSlugs)
      .where(
        and(
          eq(serverSlugs.serverId, serverId),
          notInArray(
            serverSlugs.slug,
            db
              .select({ slug: serverSlugs.slug })
              .from(serverSlugs)
              .where(eq(serverSlugs.serverId, serverId))
              .orderBy(desc(serverSlugs.createdAt))
              .limit(LIMITS.maxOldSlugs)
          )
        )
      ),
  ] as const;
}

/** The current slug of the listing that used to have this one, if any. */
export async function findMovedSlug(
  db: AppDatabase,
  slug: string
): Promise<string | null> {
  const row = await db
    .select({ slug: servers.slug })
    .from(serverSlugs)
    .innerJoin(servers, eq(servers.id, serverSlugs.serverId))
    .where(eq(serverSlugs.slug, slug))
    .get();
  return row?.slug ?? null;
}

/**
 * What a listing page throws when nobody has the slug in its URL: a redirect to
 * the listing that used to have it, or a 404. `page` is the rest of the path,
 * such as `edit/`.
 */
export async function movedOrMissing(
  event: RequestEventLoader,
  db: AppDatabase,
  page = ''
) {
  const slug = await findMovedSlug(db, event.params.slug);
  if (!slug) return event.error(404, 'Server not found');
  const redirect = event.redirect(301, `/serverlist/${slug}/${page}`);
  // Browsers keep a bare 301 for good, and would then loop between the two
  // names once a listing goes back to its old one.
  event.headers.set('Cache-Control', 'no-cache');
  return redirect;
}
