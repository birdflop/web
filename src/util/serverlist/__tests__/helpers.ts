// Runs the server list's own functions against a real, in-memory database.
import type { RequestEventBase } from '@qwik.dev/router';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { type AppDatabase, servers, users } from '~/util/db';

export function createTestDb(onQuery?: (sql: string) => void): AppDatabase {
  const sqlite = new Database(':memory:', {
    verbose: onQuery && ((sql) => onQuery(String(sql))),
  });
  // D1 always enforces these.
  sqlite.pragma('foreign_keys = ON');
  const local = drizzle(sqlite);
  migrate(local, { migrationsFolder: 'drizzle/migrations' });
  // D1's batch(), which is one transaction, run one after another. The local
  // driver has no equivalent.
  let last: Promise<unknown> = Promise.resolve();
  const batch = (queries: PromiseLike<unknown>[]) => {
    const run = async () => {
      const results: unknown[] = [];
      sqlite.exec('BEGIN');
      try {
        for (const query of queries) results.push(await query);
        sqlite.exec('COMMIT');
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
      return results;
    };
    const result = last.then(run, run);
    last = result;
    return result;
  };
  // Same query builder as D1; only the driver differs.
  return Object.assign(local, { batch }) as unknown as AppDatabase;
}

/** An R2 bucket that remembers what it holds. */
export function createTestBucket() {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    put: (key: string, bytes: Uint8Array) =>
      Promise.resolve(void objects.set(key, bytes)),
    delete: (key: string) => Promise.resolve(void objects.delete(key)),
  };
}

/** A request to a server function by `user`; "admin" is a site admin. */
export function requestBy(
  user?: string,
  bucket?: ReturnType<typeof createTestBucket>
): RequestEventBase {
  const url = new URL('https://birdflop.com/serverlist/');
  const env: Record<string, string> = { ADMINS: 'admin', AUTH_SECRET: 'x' };
  return {
    url,
    request: new Request(url, {
      method: 'POST',
      headers: {
        origin: url.origin,
        // One address each, or the vote cooldown would treat them as one.
        'CF-Connecting-IP': `203.0.113.${user?.length ?? 1}`,
      },
    }),
    headers: new Headers(),
    cookie: {},
    sharedMap: new Map([
      ['session', user ? { user: { id: user, name: user } } : undefined],
    ]),
    env: { get: (key: string) => env[key] },
    platform: { env: { UPLOADS: bucket } },
  } as unknown as RequestEventBase;
}

export async function addUsers(db: AppDatabase, ...ids: string[]) {
  await db.insert(users).values(ids.map((id) => ({ id, name: id })));
}

/** A listing with only what the database insists on. */
export async function addServer(
  db: AppDatabase,
  values: Partial<typeof servers.$inferInsert> = {}
) {
  const name = values.name ?? 'Oakhaven';
  return db
    .insert(servers)
    .values({
      name,
      slug: name.toLowerCase().replace(/ /g, '-'),
      description: 'A server',
      javaHost: 'play.example.com',
      createdAt: new Date(),
      updatedAt: new Date(),
      ...values,
    })
    .returning()
    .get();
}
