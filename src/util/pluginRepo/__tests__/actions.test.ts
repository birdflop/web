import type { RequestEventBase } from '@qwik.dev/router';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import * as database from '~/util/db';
import { addUsers, createTestDb } from '~/util/serverlist/__tests__/helpers';
import {
  addPluginVersion,
  deletePlugin,
  deletePluginVersion,
  publishPlugin,
  setForwardCompatible,
  updatePlugin,
} from '../actions';
import { getPlugins } from '../catalog';
import { jarKey } from '../storage';

const jars = new Set<string>();
const bucket = {
  head: (key: string) =>
    Promise.resolve(
      jars.has(key)
        ? { size: 1234, checksums: { sha512: new Uint8Array([1, 255]).buffer } }
        : null
    ),
  delete: (keys: string[]) =>
    Promise.resolve(keys.forEach((key) => jars.delete(key))),
};

function by(user?: string) {
  return {
    headers: new Headers(),
    cookie: {},
    sharedMap: new Map([
      ['session', user ? { user: { id: user } } : undefined],
    ]),
    env: { get: (key: string) => (key === 'ADMINS' ? 'admin' : undefined) },
    platform: { env: { UPLOADS: bucket } },
  } as unknown as RequestEventBase;
}

function upload() {
  const fileId = crypto.randomUUID();
  jars.add(jarKey(fileId)!);
  return fileId;
}

const details = {
  name: 'Test Plugin',
  summary: 'Does something useful for servers.',
  body: 'A longer description. '.repeat(10),
  license: 'MIT',
  categories: ['utility'],
  links: { source: 'https://example.com/source' },
};
const version = {
  number: '1.0.0',
  channel: 'release',
  platforms: ['paper'],
  gameVersions: ['26.4'],
  changes: '- First release\n- Works',
  fileName: 'Test Plugin.jar',
  requires: ['Vault'],
  optional: [],
};

describe('plugin directory actions', () => {
  let db: database.AppDatabase;
  beforeEach(async () => {
    jars.clear();
    db = createTestDb();
    vi.spyOn(database, 'getDB').mockReturnValue(db);
    await addUsers(db, 'admin', 'eve');
  });
  const publish = (user: string | undefined, d: unknown = details) =>
    publishPlugin.call(by(user), d, version, upload());

  it('lets only admins change anything', async () => {
    expect(await publish('admin')).toMatchObject({ success: true });
    const [plugin] = await getPlugins(db);
    for (const user of [undefined, 'eve']) {
      const denied = {
        success: false,
        error: 'Only admins can change plugins.',
      };
      expect(await publish(user, { ...details, name: 'Other' })).toEqual(
        denied
      );
      expect(
        await addPluginVersion.call(
          by(user),
          plugin.id,
          { ...version, number: '2' },
          upload()
        )
      ).toEqual(denied);
      expect(await updatePlugin.call(by(user), plugin.id, details)).toEqual(
        denied
      );
      expect(
        await deletePluginVersion.call(by(user), plugin.versions[0].id)
      ).toEqual(denied);
      expect(
        await setForwardCompatible.call(by(user), plugin.versions[0].id, true)
      ).toEqual(denied);
      expect(await deletePlugin.call(by(user), plugin.id)).toEqual(denied);
    }
    expect(await getPlugins(db)).toEqual([plugin]);
  });

  it('publishes a plugin with what storage says about its jar', async () => {
    await publish('admin');
    const [plugin] = await getPlugins(db, { slug: 'test-plugin' });
    expect(await getPlugins(db, { ownerId: 'someone-else' })).toEqual([]);
    expect(plugin).toMatchObject({ name: 'Test Plugin', author: 'admin' });
    expect(plugin.versions).toMatchObject([
      {
        number: '1.0.0',
        fileName: 'Test-Plugin.jar',
        size: 1234,
        sha512: '01ff',
        changes: ['First release', 'Works'],
        requires: ['Vault'],
      },
    ]);
  });

  it('refuses taken and reserved names, and missing jars', async () => {
    await publish('admin');
    for (const name of ['test plugin', 'Submit', 'upload'])
      expect(await publish('admin', { ...details, name })).toMatchObject({
        error: 'That name is taken.',
      });
    for (const fileId of [crypto.randomUUID(), '../serverlist/1/x'])
      expect(
        await publishPlugin.call(
          by('admin'),
          { ...details, name: 'New' },
          version,
          fileId
        )
      ).toMatchObject({ success: false });
    expect(await getPlugins(db)).toHaveLength(1);
  });

  it('adds versions, keeps the last one, and cleans up jars', async () => {
    await publish('admin');
    const [{ id, versions }] = await getPlugins(db);
    const add = (number: string) =>
      addPluginVersion.call(by('admin'), id, { ...version, number }, upload());
    expect(await add('1.0.0')).toMatchObject({ success: false });
    expect(await add('1.1.0')).toMatchObject({ success: true });
    jars.clear();
    const [updated] = await getPlugins(db);
    expect(updated.versions.map((v) => v.number)).toEqual(['1.1.0', '1.0.0']);

    const first = versions[0].id;
    expect(await deletePluginVersion.call(by('admin'), first)).toEqual({
      success: true,
    });
    expect(
      await deletePluginVersion.call(by('admin'), updated.versions[0].id)
    ).toMatchObject({ error: 'A plugin needs at least one version.' });
  });

  it('turns forward compatibility on and off', async () => {
    await publish('admin');
    const read = async () => (await getPlugins(db))[0].versions[0];
    const { id, forwardCompatible } = await read();
    expect(forwardCompatible).toBe(false);
    for (const value of [true, false]) {
      expect(await setForwardCompatible.call(by('admin'), id, value)).toEqual({
        success: true,
      });
      expect((await read()).forwardCompatible).toBe(value);
    }
    expect(
      await setForwardCompatible.call(by('admin'), 999, true)
    ).toMatchObject({ success: false });
  });

  it('deletes a plugin with its jars', async () => {
    await publish('admin');
    expect(jars.size).toBe(1);
    const [{ id }] = await getPlugins(db);
    expect(await deletePlugin.call(by('admin'), id)).toEqual({ success: true });
    expect(await getPlugins(db)).toEqual([]);
    expect(jars.size).toBe(0);
  });
});
