import type { RequestHandler } from '@qwik.dev/router';
import { and, eq, sql } from 'drizzle-orm';
import { getDB, repoPlugins, repoPluginVersions } from '~/util/db';
import { jarKey } from '~/util/pluginRepo/storage';
import { uploadsBucket } from '~/util/serverlist/uploads';

/** Sends a version's jar, and counts the download. */
export const onGet: RequestHandler = async (event) => {
  const { params, send, error, platform } = event;
  const db = getDB();
  const version = /^[1-9]\d{0,9}$/.test(params.version)
    ? await db
        .select({
          id: repoPluginVersions.id,
          fileId: repoPluginVersions.fileId,
          fileName: repoPluginVersions.fileName,
        })
        .from(repoPluginVersions)
        .innerJoin(repoPlugins, eq(repoPlugins.id, repoPluginVersions.pluginId))
        .where(
          and(
            eq(repoPluginVersions.id, Number(params.version)),
            eq(repoPlugins.slug, params.slug)
          )
        )
        .get()
    : undefined;
  const key = jarKey(version?.fileId);
  const object = key && (await uploadsBucket(event)?.get(key));
  if (!version || !object) throw error(404, 'Download not found');

  const counted = db
    .update(repoPluginVersions)
    .set({ downloads: sql`${repoPluginVersions.downloads} + 1` })
    .where(eq(repoPluginVersions.id, version.id))
    .then(undefined, (err: unknown) =>
      console.error('Error counting a download:', err)
    );
  if (platform.ctx?.waitUntil) platform.ctx.waitUntil(counted);
  else await counted;

  throw send(
    new Response(object.body, {
      headers: {
        'Content-Type': 'application/java-archive',
        'Content-Length': String(object.size),
        'Content-Disposition': `attachment; filename="${version.fileName}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  );
};
