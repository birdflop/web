import { server$ } from '@qwik.dev/router';
import { inArray } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import { adminIds } from '../auth/admin';
import { getDB, users } from '../db';

/**
 * Everyone configured as an admin. IDs without an account are kept, so the
 * list always matches the setting.
 */
export const listAdmins = server$(async function () {
  if (!checkAdmin(this)) return [];
  this.headers.set('Cache-Control', 'private, no-store');
  const ids = adminIds(this.env);
  const accounts = await getDB()
    .select({ id: users.id, name: users.name, username: users.username })
    .from(users)
    .where(inArray(users.id, ids));
  return ids.map((id) => {
    const account = accounts.find((user) => user.id === id);
    return {
      id,
      name: account?.name ?? null,
      username: account?.username ?? null,
    };
  });
});
