import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import * as database from '~/util/db';
import { serverManagers, servers, type Server } from '~/util/db';
import { createServer, deleteServer, updateServer } from '../actions';
import { LIMITS } from '../constants';
import { sniffImage, uploadObject, uploadServerBanner } from '../uploads';
import {
  addServer,
  addUsers,
  createTestBucket,
  createTestDb,
  requestBy,
} from './helpers';

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string'
        ? Array.from(new TextEncoder().encode(part))
        : part
    )
  );
const png = bytes([0x89], 'PNG\r\n', [0x1a], '\n', [0, 0, 0, 13], 'IHDR');
const jpg = bytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF');
const gif = bytes('GIF89a', [1, 0, 1, 0]);
const webp = bytes('RIFF', [36, 0, 0, 0], 'WEBPVP8 ');

describe('sniffImage', () => {
  it('recognizes the formats we accept', () => {
    expect(sniffImage(png)).toBe('png');
    expect(sniffImage(jpg)).toBe('jpg');
    expect(sniffImage(gif)).toBe('gif');
    expect(sniffImage(bytes('GIF87a'))).toBe('gif');
    expect(sniffImage(webp)).toBe('webp');
  });

  it('refuses everything else, above all what a browser could run', () => {
    for (const other of [
      '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>',
      '<!doctype html><script>alert(1)</script>',
      '%PDF-1.7',
      'GIF88a',
      'RIFF\0\0\0\0WAVEfmt ',
      'PNG',
      '',
    ])
      expect(sniffImage(bytes(other)), other).toBeNull();
  });
});

describe('uploadObject', () => {
  const file = '0b7e5a2c-1f7e-4f3e-9f43-0a4c2f6a7d11';
  it('takes the type from the name we gave the file', () => {
    expect(uploadObject(7, `${file}.gif`)).toEqual({
      key: `serverlist/7/${file}.gif`,
      type: 'image/gif',
    });
  });

  it('reaches nothing but uploads', () => {
    for (const bad of [
      `${file}.svg`,
      `${file}.html`,
      `../8/${file}.png`,
      `${file}.png/..`,
      file,
      'banner.png',
      '',
    ])
      expect(uploadObject(7, bad), bad).toBeNull();
  });
});

describe('uploading a banner', () => {
  let db: database.AppDatabase;
  let server: Server;
  let bucket: ReturnType<typeof createTestBucket>;

  beforeEach(async () => {
    db = createTestDb();
    vi.spyOn(database, 'getDB').mockReturnValue(db);
    bucket = createTestBucket();
    await addUsers(db, 'owner', 'manager', 'stranger');
    server = await addServer(db, { ownerId: 'owner' });
    await db.insert(serverManagers).values({
      serverId: server.id,
      userId: 'manager',
      createdAt: new Date(),
    });
  });

  const upload = (user: string | undefined, file: Uint8Array) =>
    uploadServerBanner.call(requestBy(user, bucket), server.id, file);
  const banner = async () =>
    (await db.select().from(servers).where(eq(servers.id, server.id)).get())
      ?.bannerUrl;
  const keys = () => [...bucket.objects.keys()];

  it('stores it and shows it on the listing', async () => {
    expect(await upload('manager', gif)).toEqual({ success: true });
    const file = keys()[0].split('/').at(-1);
    expect(keys()).toEqual([`serverlist/${server.id}/${file}`]);
    expect(await banner()).toBe(`/serverlist/id/${server.id}/uploads/${file}`);
  });

  it('refuses strangers, oversized files and files that are not images', async () => {
    const big = new Uint8Array(LIMITS.bannerBytes + 1);
    big.set(png);
    for (const [user, file] of [
      [undefined, png],
      ['stranger', png],
      ['owner', big],
      ['owner', bytes('<svg/>')],
      ['owner', new Uint8Array()],
      ['owner', 'not bytes' as unknown as Uint8Array],
    ] as const)
      expect(await upload(user, file)).toMatchObject({ success: false });
    expect(keys()).toEqual([]);
    expect(await banner()).toBeNull();
  });

  it('says so when storage is not set up', async () => {
    expect(
      await uploadServerBanner.call(requestBy('owner'), server.id, png)
    ).toMatchObject({ success: false });
    expect(await banner()).toBeNull();
  });

  it('deletes the old file when it is replaced, removed or the listing goes', async () => {
    const asOwner = requestBy('owner', bucket);
    await upload('owner', png);
    const [first] = keys();
    await upload('owner', jpg);
    expect(keys()).toHaveLength(1);
    expect(keys()).not.toContain(first);

    await updateServer.call(asOwner, server.id, { bannerUrl: '' });
    expect(keys()).toEqual([]);

    await upload('owner', webp);
    await updateServer.call(asOwner, server.id, {
      bannerUrl: 'https://example.com/banner.png',
    });
    expect(keys()).toEqual([]);

    await upload('owner', webp);
    await deleteServer.call(asOwner, server.id);
    expect(keys()).toEqual([]);
  });

  it('keeps it when something else is edited', async () => {
    await upload('owner', png);
    const before = await banner();
    await updateServer.call(requestBy('manager', bucket), server.id, {
      shortDescription: 'New',
    });
    expect(await banner()).toBe(before);
    expect(keys()).toHaveLength(1);
  });

  it('cannot be pointed at, or used to delete, another listing’s file', async () => {
    await upload('owner', png);
    const theirs = (await banner())!;
    const mine = await addServer(db, { name: 'Mine', ownerId: 'stranger' });
    const request = requestBy('stranger', bucket);
    expect(
      await updateServer.call(request, mine.id, { bannerUrl: theirs })
    ).toMatchObject({ success: false });
    expect(
      await createServer.call(request, {
        name: 'Another',
        description: 'x',
        javaHost: 'play.example.com',
        bannerUrl: theirs,
      })
    ).toMatchObject({ success: false });
    await deleteServer.call(request, mine.id);
    expect(keys()).toHaveLength(1);
  });
});
