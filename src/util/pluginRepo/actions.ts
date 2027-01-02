// Everything that changes the plugin directory. Only site admins may, and
// every function here checks that itself: hiding a button doesn't stop anyone.

import { server$, type RequestEventBase } from '@qwik.dev/router';
import { and, count, eq, sql } from 'drizzle-orm';
import { checkAdmin } from '~/routes/layout';
import { getDB, repoPlugins, repoPluginVersions } from '~/util/db';
import { fail, sessionUserId } from '~/util/serverlist/access';
import { RESERVED_SLUGS, slugify } from './query';
import { deleteJars, storedJar } from './storage';
import { checkDetails, checkVersion } from './validate';

const UNAUTHORIZED = 'Only admins can change plugins.';
const MISSING = "That plugin doesn't exist.";

const findPlugin = (id: unknown) =>
  Number.isInteger(id)
    ? getDB()
        .select({ id: repoPlugins.id, slug: repoPlugins.slug })
        .from(repoPlugins)
        .where(eq(repoPlugins.id, id as number))
        .get()
    : undefined;

/** A checked version together with the jar that was uploaded for it. */
async function newVersion(
  event: RequestEventBase,
  input: unknown,
  fileId: unknown
) {
  const version = checkVersion(input);
  if ('error' in version) return version;
  const jar = await storedJar(event, fileId);
  if (!jar) return { error: 'The jar was not uploaded. Please try again.' };
  return {
    value: { ...version.value, ...jar, fileId: fileId as string },
  };
}

export const publishPlugin = server$(async function (
  detailsInput: unknown,
  versionInput: unknown,
  fileId: string
) {
  const ownerId = sessionUserId(this);
  if (!ownerId || !checkAdmin(this)) return fail(UNAUTHORIZED);
  const details = checkDetails(detailsInput);
  if ('error' in details) return fail(details.error);
  const slug = slugify(details.value.name);
  if (!slug) return fail('The name needs at least one letter or number.');
  const version = await newVersion(this, versionInput, fileId);
  if ('error' in version) return fail(version.error);

  const db = getDB();
  const taken =
    RESERVED_SLUGS.includes(slug) ||
    (await db
      .select({ id: repoPlugins.id })
      .from(repoPlugins)
      .where(eq(repoPlugins.slug, slug))
      .get());
  if (taken) return fail('That name is taken.');

  const now = new Date();
  try {
    // Together, so a plugin can't end up without a version.
    await db.batch([
      db.insert(repoPlugins).values({
        ...details.value,
        slug,
        ownerId,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(repoPluginVersions).values({
        ...version.value,
        pluginId: sql`(SELECT ${repoPlugins.id} FROM ${repoPlugins} WHERE ${repoPlugins.slug} = ${slug})`,
        createdAt: now,
      }),
    ]);
  } catch (err) {
    console.error('Error publishing plugin:', err);
    return fail('The plugin could not be saved. Please try again.');
  }
  return { success: true as const, slug };
});

export const addPluginVersion = server$(async function (
  pluginId: number,
  versionInput: unknown,
  fileId: string
) {
  if (!checkAdmin(this)) return fail(UNAUTHORIZED);
  const plugin = await findPlugin(pluginId);
  if (!plugin) return fail(MISSING);
  const version = await newVersion(this, versionInput, fileId);
  if ('error' in version) return fail(version.error);

  const db = getDB();
  const exists = await db
    .select({ id: repoPluginVersions.id })
    .from(repoPluginVersions)
    .where(
      and(
        eq(repoPluginVersions.pluginId, plugin.id),
        eq(repoPluginVersions.number, version.value.number)
      )
    )
    .get();
  if (exists) return fail(`Version ${version.value.number} already exists.`);

  const now = new Date();
  try {
    await db.batch([
      db
        .insert(repoPluginVersions)
        .values({ ...version.value, pluginId: plugin.id, createdAt: now }),
      db
        .update(repoPlugins)
        .set({ updatedAt: now })
        .where(eq(repoPlugins.id, plugin.id)),
    ]);
  } catch (err) {
    console.error('Error adding plugin version:', err);
    return fail('The version could not be saved. Please try again.');
  }
  return { success: true as const, slug: plugin.slug };
});

/** The address stays the same when the name changes, so links keep working. */
export const updatePlugin = server$(async function (
  pluginId: number,
  detailsInput: unknown
) {
  if (!checkAdmin(this)) return fail(UNAUTHORIZED);
  const plugin = await findPlugin(pluginId);
  if (!plugin) return fail(MISSING);
  const details = checkDetails(detailsInput);
  if ('error' in details) return fail(details.error);
  try {
    await getDB()
      .update(repoPlugins)
      .set(details.value)
      .where(eq(repoPlugins.id, plugin.id));
  } catch (err) {
    console.error('Error updating plugin:', err);
    return fail('The plugin could not be saved. Please try again.');
  }
  return { success: true as const, slug: plugin.slug };
});

export const deletePlugin = server$(async function (pluginId: number) {
  if (!checkAdmin(this)) return fail(UNAUTHORIZED);
  const plugin = await findPlugin(pluginId);
  if (!plugin) return fail(MISSING);
  const db = getDB();
  const files = await db
    .select({ fileId: repoPluginVersions.fileId })
    .from(repoPluginVersions)
    .where(eq(repoPluginVersions.pluginId, plugin.id));
  try {
    await db.delete(repoPlugins).where(eq(repoPlugins.id, plugin.id));
  } catch (err) {
    console.error('Error deleting plugin:', err);
    return fail('The plugin could not be deleted. Please try again.');
  }
  await deleteJars(
    this,
    files.map(({ fileId }) => fileId)
  );
  return { success: true as const };
});

export const deletePluginVersion = server$(async function (versionId: number) {
  if (!checkAdmin(this)) return fail(UNAUTHORIZED);
  const db = getDB();
  const version = Number.isInteger(versionId)
    ? await db
        .select()
        .from(repoPluginVersions)
        .where(eq(repoPluginVersions.id, versionId))
        .get()
    : undefined;
  if (!version) return fail("That version doesn't exist.");
  const others = await db
    .select({ total: count() })
    .from(repoPluginVersions)
    .where(eq(repoPluginVersions.pluginId, version.pluginId))
    .get();
  if ((others?.total ?? 0) < 2)
    return fail('A plugin needs at least one version.');
  try {
    await db
      .delete(repoPluginVersions)
      .where(eq(repoPluginVersions.id, version.id));
  } catch (err) {
    console.error('Error deleting plugin version:', err);
    return fail('The version could not be deleted. Please try again.');
  }
  await deleteJars(this, [version.fileId]);
  return { success: true as const };
});

export const setForwardCompatible = server$(async function (
  versionId: number,
  forwardCompatible: boolean
) {
  if (!checkAdmin(this)) return fail(UNAUTHORIZED);
  if (!Number.isInteger(versionId)) return fail("That version doesn't exist.");
  try {
    const [updated] = await getDB()
      .update(repoPluginVersions)
      .set({ forwardCompatible: forwardCompatible === true })
      .where(eq(repoPluginVersions.id, versionId))
      .returning({ id: repoPluginVersions.id });
    if (!updated) return fail("That version doesn't exist.");
  } catch (err) {
    console.error('Error updating plugin version:', err);
    return fail('The version could not be saved. Please try again.');
  }
  return { success: true as const };
});
