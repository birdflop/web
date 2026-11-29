import { describe, expect, it } from 'vite-plus/test';

import {
  checkoutUrl,
  closestSize,
  fromPrice,
  monthlyPrice,
  plans,
  reimbursedPct,
  suggestRam,
} from '../plans';
import { fileToRoute, sitemapRoutes } from '../../routes/sitemap.xml/routes';

describe('plan pricing', () => {
  it('derives last quarter reimbursement shares from the per-GB prices', () => {
    expect(reimbursedPct(plans['EU Premium'])).toBe(26);
    expect(reimbursedPct(plans['US Premium'])).toBe(33.7);
  });

  it('prices plan sizes by the billed and reimbursed rates', () => {
    expect(monthlyPrice(plans['EU Premium'], 4)).toEqual({
      billed: 8,
      afterRebate: 5.92,
    });
    expect(fromPrice(plans['US Premium+'])).toBe(36);
  });

  it('builds an encoded Blesta checkout link', () => {
    const url = new URL(
      checkoutUrl(plans['EU Premium'], 8, 'Tom & Jerry SMP', '')
    );
    expect(url.pathname).toBe('/plugin/quick_order/main/index/eu-premium/');
    expect(url.searchParams.get('pricing_id')).toBe('10');
    expect(url.searchParams.get('group_id')).toBe('9');
    expect(url.searchParams.get('server_name')).toBe('Tom & Jerry SMP');
  });
});

describe('RAM helper', () => {
  it('suggests more RAM for more players and for modpacks', () => {
    expect(suggestRam(5, 'vanilla')).toBe(4);
    expect(suggestRam(10, 'vanilla')).toBe(6);
    expect(suggestRam(60, 'vanilla')).toBe(12);
    expect(suggestRam(5, 'modded')).toBe(8);
    expect(suggestRam(Infinity, 'modded')).toBe(20);
  });

  it('falls back to the closest size a plan offers', () => {
    expect(closestSize(plans['US Premium'], 12)).toBe(8);
    expect(closestSize(plans['US Premium+'], 4)).toBe(12);
    expect(closestSize(plans['EU Premium'], 6)).toBe(6);
  });
});

describe('sitemap routes', () => {
  it('maps route files to URLs and skips dynamic and private pages', () => {
    expect(fileToRoute('/src/routes/index.tsx')).toBe('/');
    expect(fileToRoute('/src/routes/privacy/index@markdown.md')).toBe(
      '/privacy/'
    );
    expect(fileToRoute('/src/routes/serverlist/[slug]/index.tsx')).toBeNull();

    const locs = sitemapRoutes([
      '/src/routes/index.tsx',
      '/src/routes/plans/index.tsx',
      '/src/routes/admin/index@profile.tsx',
      '/src/routes/docs/games/hytale/index.md',
    ]).map((r) => [r.loc, r.priority]);
    expect(locs).toEqual([
      ['/', 1],
      ['/docs/games/hytale/', 0.5],
      ['/plans/', 0.9],
    ]);
  });
});
