import { eq } from 'drizzle-orm';
import { type AppDatabase, type PublicPreset, presets, users } from '~/util/db';

// Only these author fields belong in profiles and serialized preset responses.
const authorFields = {
  id: users.id,
  name: users.name,
  image: users.image,
};

export const presetWithAuthor = { presets, user: authorFields };

export async function getPresetProfile(db: AppDatabase, userId: string) {
  const userInfo = await db
    .select(authorFields)
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!userInfo) throw new Error('User not found');

  let rows: PublicPreset[] = [];
  const errors: string[] = [];
  try {
    rows = await db
      .select()
      .from(presets)
      .where(eq(presets.userId, userInfo.id));
  } catch (err) {
    errors.push(
      `Error fetching presets: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const userPresets = rows.map((preset) => ({ ...preset, user: userInfo }));
  return { userInfo, userPresets, errors };
}
