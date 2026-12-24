import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  type AppDatabase,
  servers,
  serverStatus,
  serverVotes,
} from '~/util/db';
import {
  getBannerData,
  parseServerId,
  renderBanner,
  type BannerData,
} from '../banner';
import { bannerEmbeds } from '../bannerEmbed';

const data: BannerData = {
  name: 'Oakhaven',
  address: 'play.oakhaven.net',
  icon: null,
  online: true,
  players: 1234,
  maxPlayers: 2000,
  monthlyVotes: 1,
  rank: 3,
};

describe('renderBanner', () => {
  it('shows the live numbers', () => {
    const svg = renderBanner(data, 'dark');
    expect(svg).toContain('1,234 / 2,000 online');
    expect(svg).toContain('#3 with 1 vote this month');
    expect(svg).toContain('play.oakhaven.net');
  });

  it('shows offline, and claims nothing before the first poll', () => {
    expect(renderBanner({ ...data, online: false }, 'dark')).toContain(
      'Offline'
    );
    const unpolled = renderBanner({ ...data, online: null }, 'light');
    expect(unpolled).not.toMatch(/online|offline/i);
  });

  it('escapes owner-written text and ignores unsafe icons', () => {
    const svg = renderBanner(
      {
        ...data,
        name: '"><script>\u0007&',
        icon: 'data:image/svg+xml;base64,AAAA"/><script>',
      },
      'dark'
    );
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain('\u0007');
    expect(svg).toContain('&quot;&gt;&lt;script&gt;&amp;');
  });

  it('shortens long names', () => {
    const svg = renderBanner({ ...data, name: 'A'.repeat(50) }, 'dark');
    expect(svg).toContain(`>${'A'.repeat(24)}…<`);
  });
});

describe('bannerEmbeds', () => {
  it('links by id and escapes the name for each format', () => {
    const embeds = bannerEmbeds(7, 'A "B" <C> [D]', 'light');
    expect(embeds.HTML).toBe(
      '<a href="https://birdflop.com/serverlist/id/7/"><img src="https://birdflop.com/serverlist/id/7/banner.svg?theme=light" alt="Vote for A &quot;B&quot; &lt;C&gt; [D] on Birdflop" width="468" height="60"></a>'
    );
    expect(embeds.Markdown).toContain('\\[D\\] on Birdflop](');
    expect(embeds.BBCode).toBe(
      '[url=https://birdflop.com/serverlist/id/7/][img]https://birdflop.com/serverlist/id/7/banner.svg?theme=light[/img][/url]'
    );
  });
});

describe('parseServerId', () => {
  it('accepts only plain positive integers', () => {
    expect(parseServerId('12')).toBe(12);
    for (const bad of ['0', '-1', '1.5', '1e3', 'abc', '', undefined])
      expect(parseServerId(bad)).toBeNull();
  });
});

describe('getBannerData', () => {
  let db: AppDatabase;

  beforeAll(async () => {
    const local = drizzle(new Database(':memory:'));
    migrate(local, { migrationsFolder: 'drizzle/migrations' });
    db = local as unknown as AppDatabase;
    const votes = [3, 5, 3, 0];
    for (const [i, count] of votes.entries()) {
      const id = i + 1;
      await db.insert(servers).values({
        id,
        name: `s${id}`,
        slug: `s${id}`,
        description: 'd',
        javaHost: 'play.example.com',
      });
      // An old vote never counts toward this month's rank.
      const dates = [
        ...Array.from({ length: count }, () => new Date()),
        new Date(0),
      ];
      for (const [v, createdAt] of dates.entries())
        await db
          .insert(serverVotes)
          .values({ serverId: id, username: `v${v}`, createdAt });
    }
    await db.insert(serverStatus).values({
      serverId: 1,
      online: true,
      players: 4,
      maxPlayers: 10,
      edition: 'java',
      host: 'play.example.com',
      checkedAt: new Date(),
    });
  });

  it('ranks by votes this month, with ties sharing a place', async () => {
    const ranks = [];
    for (const id of [1, 2, 3, 4])
      ranks.push((await getBannerData(db, id))?.rank);
    expect(ranks).toEqual([2, 1, 2, null]);
    expect(await getBannerData(db, 99)).toBeNull();
  });

  it('includes the last polled status', async () => {
    expect(await getBannerData(db, 1)).toMatchObject({
      online: true,
      players: 4,
      maxPlayers: 10,
      address: 'play.example.com',
    });
    expect((await getBannerData(db, 2))?.online).toBeNull();
  });
});
