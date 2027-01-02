// Plugin jars, kept in the UPLOADS R2 bucket under plugins/<fileId>.jar.

import type { RequestEventBase } from '@qwik.dev/router';
import { uploadsBucket } from '~/util/serverlist/uploads';

const FILE_ID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Where a jar is stored; null for anything that isn't a file ID. */
export function jarKey(fileId: unknown): string | null {
  return typeof fileId === 'string' && FILE_ID_RE.test(fileId)
    ? `plugins/${fileId}.jar`
    : null;
}

/** Jars are zip files, which start with "PK\x03\x04". */
export function isZip(bytes: Uint8Array): boolean {
  return [0x50, 0x4b, 0x03, 0x04].every((byte, i) => bytes[i] === byte);
}

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');

/** Size and hash of an uploaded jar, as storage measured them. */
export async function storedJar(event: RequestEventBase, fileId: unknown) {
  const key = jarKey(fileId);
  const object = key && (await uploadsBucket(event)?.head(key));
  return object && object.checksums.sha512
    ? { size: object.size, sha512: toHex(object.checksums.sha512) }
    : null;
}

/** Delete jars that no version uses any more. */
export async function deleteJars(event: RequestEventBase, fileIds: string[]) {
  const keys = fileIds.map(jarKey).filter((key) => key !== null);
  if (!keys.length) return;
  try {
    await uploadsBucket(event)?.delete(keys);
  } catch (err) {
    // A stray file costs next to nothing; the change itself went through.
    console.error('Error deleting plugin jars:', err);
  }
}
