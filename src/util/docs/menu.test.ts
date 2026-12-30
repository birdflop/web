import { expect, test } from 'vite-plus/test';
import { buildMenu, searchGuides } from './index';

const pages = {
  '/docs/servers/file-transfer/': {
    title: 'Uploading a world',
    keywords: ['SFTP'],
  },
  '/docs/': { title: 'Welcome' },
  '/docs/servers/setup/install/': {
    title: 'Getting started',
    description: 'Install the client',
  },
  '/docs/servers/setup/': { title: 'Setup' },
};

test('only published pages get links, even if their children are loaded first', () => {
  const [home, servers] = buildMenu(pages);
  expect(home.href).toBe('/docs/');
  expect(servers.href).toBeUndefined();
  expect(servers.items?.map((entry) => entry.href)).toEqual([
    '/docs/servers/file-transfer/',
    '/docs/servers/setup/',
  ]);
  expect(servers.items?.[1].items?.[0].href).toBe(
    '/docs/servers/setup/install/'
  );
});

test('guide titles can change without moving entries in the menu', () => {
  const [guides] = buildMenu({
    '/docs/guides/minecraft/installing_plugins/': {
      title: 'Installing Plugins',
    },
    '/docs/guides/minecraft/forge_server_setup/': {
      title: 'Minecraft Forge Server Setup',
    },
  });
  expect(guides.items?.[0].items?.map(({ text }) => text)).toEqual([
    'Minecraft Forge Server Setup',
    'Installing Plugins',
  ]);
});

test('guide search matches words across titles, paths, descriptions and keywords', () => {
  expect(
    searchGuides(pages, ' SftP  file WORLD ').map(([path]) => path)
  ).toEqual(['/docs/servers/file-transfer/']);
  expect(searchGuides(pages, 'CLIENT server').map(([path]) => path)).toEqual([
    '/docs/servers/setup/install/',
  ]);
  expect(searchGuides(pages, 'file-transfer')).toHaveLength(1);
  expect(searchGuides(pages, 'client sftp')).toHaveLength(0);
});
