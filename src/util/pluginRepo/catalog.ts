import { and, desc, eq } from 'drizzle-orm';
import {
  repoPlugins,
  repoPluginVersions,
  users,
  type AppDatabase,
} from '~/util/db';
import type { RepoPlugin } from './types';

/** Every plugin with its versions, or only those with a given slug or owner. */
export async function getPlugins(
  db: AppDatabase,
  by: { slug?: string; ownerId?: string } = {}
): Promise<RepoPlugin[]> {
  const only = and(
    by.slug === undefined ? undefined : eq(repoPlugins.slug, by.slug),
    by.ownerId === undefined ? undefined : eq(repoPlugins.ownerId, by.ownerId)
  );
  const [plugins, versions] = await Promise.all([
    db
      .select({ plugin: repoPlugins, author: users.name })
      .from(repoPlugins)
      .leftJoin(users, eq(users.id, repoPlugins.ownerId))
      .where(only),
    db
      .select({ version: repoPluginVersions })
      .from(repoPluginVersions)
      .innerJoin(repoPlugins, eq(repoPlugins.id, repoPluginVersions.pluginId))
      .where(only)
      .orderBy(desc(repoPluginVersions.createdAt), desc(repoPluginVersions.id)),
  ]);

  const byPlugin = new Map<number, (typeof versions)[number]['version'][]>();
  for (const { version } of versions) {
    const group = byPlugin.get(version.pluginId);
    if (group) group.push(version);
    else byPlugin.set(version.pluginId, [version]);
  }

  return plugins.map(({ plugin, author }) => {
    const own = byPlugin.get(plugin.id) ?? [];
    return {
      id: plugin.id,
      slug: plugin.slug,
      name: plugin.name,
      author: author ?? 'Birdflop',
      summary: plugin.summary,
      body: plugin.body,
      categories: plugin.categories,
      license: plugin.license,
      links: plugin.links,
      downloads: own.reduce((total, v) => total + v.downloads, 0),
      created: plugin.createdAt.toISOString(),
      updated: plugin.updatedAt.toISOString(),
      versions: own.map((v) => ({
        id: v.id,
        number: v.number,
        channel: v.channel,
        published: v.createdAt.toISOString(),
        gameVersions: v.gameVersions,
        forwardCompatible: v.forwardCompatible,
        platforms: v.platforms,
        downloads: v.downloads,
        size: v.size,
        sha512: v.sha512,
        fileName: v.fileName,
        requires: v.requires,
        optional: v.optional,
        changes: v.changes
          .split('\n')
          .map((line) => line.replace(/^\s*[-*]\s+/, '').trim())
          .filter(Boolean),
      })),
    };
  });
}
