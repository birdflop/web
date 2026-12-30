// Banner images that owners upload, kept in the UPLOADS R2 bucket.
//
// A listing's bannerUrl is either an outside URL or the path of its upload,
// `/serverlist/id/<listing>/uploads/<file>`. Only uploadServerBanner writes
// such a path (the form may leave one alone but not submit one), and it names
// the listing, so nobody can point at, or cause the deletion of, someone
// else's file.

import { server$, type RequestEventBase } from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import { servers } from '~/util/db';
import { fail, getServerAccess } from './access';
import { LIMITS, UPLOAD_TYPES, type UploadExtension } from './constants';

const FILE_RE = /^[0-9a-f-]{36}\.(png|jpg|gif|webp)$/;
const PATH_RE = /^\/serverlist\/id\/([1-9]\d*)\/uploads\/([^/]+)$/;

/**
 * The format, going by the bytes. The name and type a browser sends are only
 * claims, and these files are served from our own domain.
 */
export function sniffImage(bytes: Uint8Array): UploadExtension | null {
  const has = (offset: number, ...expected: number[]) =>
    expected.every((byte, i) => bytes[offset + i] === byte);
  if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (has(0, 0xff, 0xd8, 0xff)) return 'jpg';
  // "GIF87a" or "GIF89a"
  if (
    has(0, 0x47, 0x49, 0x46, 0x38, 0x37, 0x61) ||
    has(0, 0x47, 0x49, 0x46, 0x38, 0x39, 0x61)
  )
    return 'gif';
  // "RIFF" <size> "WEBP"
  if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50))
    return 'webp';
  return null;
}

/** Where a file is stored and what to serve it as; null for a bad name. */
export function uploadObject(serverId: number, file: string) {
  const extension = FILE_RE.exec(file)?.[1] as UploadExtension | undefined;
  return extension
    ? { key: `serverlist/${serverId}/${file}`, type: UPLOAD_TYPES[extension] }
    : null;
}

/** The storage key behind a listing's banner, if it is an upload. */
function uploadKey(bannerUrl: string | null): string | null {
  const match = PATH_RE.exec(bannerUrl ?? '');
  return match ? (uploadObject(Number(match[1]), match[2])?.key ?? null) : null;
}

/** The storage for uploads, unless this deployment has none (wrangler.jsonc). */
export function uploadsBucket(event: RequestEventBase): R2Bucket | undefined {
  return (event.platform.env as { UPLOADS?: R2Bucket } | undefined)?.UPLOADS;
}

/** Delete a listing's uploaded banner once nothing shows it any more. */
export async function deleteUpload(
  event: RequestEventBase,
  bannerUrl: string | null
): Promise<void> {
  const key = uploadKey(bannerUrl);
  if (!key) return;
  try {
    await uploadsBucket(event)?.delete(key);
  } catch (err) {
    // A stray file costs next to nothing; the change itself went through.
    console.error(`Error deleting upload ${key}:`, err);
  }
}

/** Store an image and make it the listing's banner. */
export const uploadServerBanner = server$(async function (
  serverId: number,
  bytes: Uint8Array
) {
  const access = await getServerAccess(this, serverId);
  if ('error' in access) return fail(access.error);
  const { db, server } = access;

  // Types don't survive the server$ boundary, so check before using them.
  if (!(bytes instanceof Uint8Array) || bytes.length === 0)
    return fail('Choose an image to upload.');
  if (bytes.length > LIMITS.bannerBytes)
    return fail(`Banners can be up to ${LIMITS.bannerBytes / 1024 / 1024} MB.`);
  const extension = sniffImage(bytes);
  if (!extension) return fail('Banners must be PNG, JPEG, GIF or WebP images.');
  const bucket = uploadsBucket(this);
  if (!bucket) return fail('Uploads are unavailable right now.');

  const file = `${crypto.randomUUID()}.${extension}`;
  const { key, type } = uploadObject(server.id, file)!;
  try {
    await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
    await db
      .update(servers)
      .set({
        bannerUrl: `/serverlist/id/${server.id}/uploads/${file}`,
        updatedAt: new Date(),
      })
      .where(eq(servers.id, server.id));
  } catch (err) {
    console.error('Error uploading banner:', err);
    return fail('The banner could not be saved. Please try again.');
  }
  await deleteUpload(this, server.bannerUrl);
  return { success: true as const };
});
