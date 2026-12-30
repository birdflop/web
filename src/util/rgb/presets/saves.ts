import { and, eq, exists, notExists, sql } from 'drizzle-orm';
import { type AppDatabase, presets, savedPresets } from '~/util/db';

/** Set the desired state, returning the stored count even for a retry. */
export async function setPresetSaved(
  db: AppDatabase,
  userId: string,
  presetId: number,
  saved: boolean
) {
  const key = and(
    eq(savedPresets.userId, userId),
    eq(savedPresets.presetId, presetId)
  );
  const membership = db
    .select({ id: savedPresets.presetId })
    .from(savedPresets)
    .where(key);
  const changes = saved ? notExists(membership) : exists(membership);

  // D1 executes a batch transactionally. Check the composite key before the
  // insert/delete, so repeated requests can't count the same change twice.
  const [updated] = await db.batch([
    db
      .update(presets)
      .set({
        saves: sql`max(0, ${presets.saves} + case when ${changes} then ${saved ? 1 : -1} else 0 end)`,
      })
      .where(eq(presets.id, presetId))
      .returning({ saves: presets.saves }),
    saved
      ? db
          .insert(savedPresets)
          .values({ userId, presetId })
          .onConflictDoNothing()
      : db.delete(savedPresets).where(key),
  ]);

  return updated[0]?.saves;
}
