import { sql, type SQL } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import type * as DatabaseSchema from '../../drizzle/schema';

export * from '../../drizzle/schema';

export type AppDatabase = DrizzleD1Database<typeof DatabaseSchema>;

let _db: AppDatabase;

export function getDB() {
  if (!_db) throw new Error('DB not set');
  return _db;
}

export async function initializeDbIfNeeded(
  factory: () => Promise<AppDatabase>
) {
  if (!_db) _db = await factory();
}

/** Whether a column contains some text, in any case. Not LIKE: D1 refuses
 * patterns over 50 bytes, and % and _ would have a special meaning. */
export function containsInsensitive(column: SQLiteColumn, value: string): SQL {
  return sql`instr(lower(${column}), lower(${value})) > 0`;
}
