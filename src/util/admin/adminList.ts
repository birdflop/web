import { server$ } from '@qwik.dev/router';
import { inArray } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import { adminEntries } from '../auth/admin';
import { getDB, users } from '../db';

/**
 * Everyone configured as an admin. IDs without an account are kept, so the
 * list always matches the settings.
 */
export const listAdmins = server$(async function () {
  if (!checkAdmin(this)) return [];
  this.headers.set('Cache-Control', 'private, no-store');
  const entries = adminEntries(this.env);
  const accounts = await getDB()
    .select({ id: users.id, name: users.name, username: users.username })
    .from(users)
    .where(
      inArray(
        users.id,
        entries.map(({ id }) => id)
      )
    );
  return entries.map((entry) => {
    const account = accounts.find(({ id }) => id === entry.id);
    return {
      ...entry,
      name: account?.name ?? null,
      username: account?.username ?? null,
    };
  });
});
