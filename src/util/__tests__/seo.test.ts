import { describe, expect, it } from 'vite-plus/test';
import {
  absoluteUrl,
  docsDate,
  indexableVersion,
  jsonLd,
  listingDescription,
  serverListCanonicalPath,
  serverListDescription,
  serverListHeading,
  serverListTitle,
  serverListView,
} from '../seo';
import { createSitemap } from '~/routes/sitemap.xml/create-sitemap';
import { serverListEntries, sitemapRoutes } from '~/routes/sitemap.xml/routes';

const now = new Date('2026-12-31T23:00:00Z');
const view = (query: string) => serverListView(new URLSearchParams(query));

describe('absoluteUrl', () => {
  it('always uses the bare domain', () => {
    expect(absoluteUrl('/serverlist/')).toBe(
      'https://birdflop.com/serverlist/'
    );
    expect(absoluteUrl('plans/')).toBe('https://birdflop.com/plans/');
  });
});

describe('jsonLd', () => {
  it('cannot close the script tag from user text', () => {
    const out = jsonLd({ name: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('</script>');
    expect(JSON.parse(out)).toEqual({
      name: '</script><script>alert(1)</script>',
    });
  });
});

describe('server list canonical', () => {
  it('keeps only indexable filters, in a fixed order', () => {
    expect(
      serverListCanonicalPath(
        view(
          'sort=newest&page=2&search=acorn&edition=java&tag=Survival&online=true'
        )
      )
    ).toBe('/serverlist/?tag=Survival&edition=java&page=2');
  });

  it('drops invalid tags, editions and page 1', () => {
    expect(
      serverListCanonicalPath(view('tag=NotATag&edition=both&page=1'))
    ).toBe('/serverlist/');
  });

  it('only indexes real version numbers', () => {
    expect(indexableVersion(' 1.21.4 ')).toBe('1.21.4');
    expect(indexableVersion('1.21')).toBe('1.21');
    expect(indexableVersion('buy cheap gold')).toBe('');
    expect(serverListCanonicalPath(view('version=<b>spam</b>'))).toBe(
      '/serverlist/'
    );
  });
});

describe('server list titles', () => {
  it('names filtered views', () => {
    const v = view('tag=Survival&edition=bedrock');
    expect(serverListHeading(v)).toBe('Bedrock Survival Minecraft Servers');
    expect(serverListTitle(v, now)).toBe(
      'Top Bedrock Survival Minecraft Servers, December 2026 - Birdflop'
    );
    expect(serverListDescription(v, 4)).toContain(
      '4 Bedrock Survival Minecraft servers'
    );
  });

  it('keeps the main list title and marks later pages', () => {
    expect(serverListTitle(view(''), now)).toBe(
      'Minecraft Server List: Top Servers, December 2026 - Birdflop'
    );
    expect(serverListTitle(view('page=3'), now)).toBe(
      'Minecraft Server List - Page 3 - Birdflop'
    );
  });
});

describe('listing description', () => {
  it('leads with the address when there is one', () => {
    expect(listingDescription('AcornMC', 'play.acornmc.org', 'Economy.')).toBe(
      'AcornMC server IP: play.acornmc.org. Economy.'
    );
    expect(listingDescription('AcornMC', null, 'Economy.')).toBe(
      'AcornMC server IP. Economy.'
    );
  });
});

describe('docsDate', () => {
  it('reads MM-DD-YYYY and rejects anything else', () => {
    expect(docsDate('12-23-2026')?.toISOString()).toBe(
      '2026-12-23T00:00:00.000Z'
    );
    expect(docsDate('2026-12-23')).toBeUndefined();
    expect(docsDate(undefined)).toBeUndefined();
  });
});

describe('sitemap', () => {
  it('dates docs pages and leaves out utility routes', () => {
    const entries = sitemapRoutes(
      [
        '/src/routes/docs/guides/index.mdx',
        '/src/routes/llms.txt/index.tsx',
        '/src/routes/plans/index.tsx',
      ],
      (route) => (route.startsWith('/docs/') ? now : undefined)
    );
    expect(entries.map((e) => e.loc)).toEqual(['/docs/guides/', '/plans/']);
    expect(entries[0].lastmod).toBe(now);
  });

  it('lists the plugin directory, but not its publish page', () => {
    const entries = sitemapRoutes([
      '/src/routes/plugins/index.tsx',
      '/src/routes/plugins/submit/index.tsx',
    ]);
    expect(entries.map((e) => e.loc)).toEqual(['/plugins/']);
  });

  const listings = [
    {
      slug: 'acornmc',
      edition: 'java',
      tags: ['Survival', 'Economy'],
      updatedAt: new Date('2026-11-01T00:00:00Z'),
    },
    {
      slug: 'luminara',
      edition: 'both',
      tags: ['Survival'],
      updatedAt: new Date('2026-11-20T00:00:00Z'),
    },
  ];

  it('lists every server and only non-empty filter pages', () => {
    const locs = serverListEntries(listings).map((e) => e.loc);
    expect(locs).toContain('/serverlist/acornmc/');
    expect(locs).toContain('/serverlist/luminara/');
    expect(locs).toContain('/serverlist/?tag=Survival');
    expect(locs).toContain('/serverlist/?edition=java');
    expect(locs).toContain('/serverlist/?edition=bedrock');
    expect(locs).not.toContain('/serverlist/?tag=Skyblock');
  });

  it('uses the newest listing as a filter page lastmod', () => {
    const survival = serverListEntries(listings).find(
      (e) => e.loc === '/serverlist/?tag=Survival'
    );
    expect(survival?.lastmod?.toISOString()).toBe('2026-11-20T00:00:00.000Z');
  });

  it('escapes query strings and writes lastmod', () => {
    const xml = createSitemap([
      {
        loc: '/serverlist/?tag=PvP&edition=java',
        priority: 0.6,
        lastmod: new Date('2026-11-01T00:00:00Z'),
      },
    ]);
    expect(xml).toContain(
      '<loc>https://birdflop.com/serverlist/?tag=PvP&amp;edition=java</loc>'
    );
    expect(xml).toContain('<lastmod>2026-11-01T00:00:00.000Z</lastmod>');
  });
});
