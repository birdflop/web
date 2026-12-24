import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { isFromGoogleAd } from '../googleAds';

describe('conversions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** A page load on a fresh copy of the module, which holds state. */
  async function visit({ search = '?gclid=abc', gpc = false } = {}) {
    const win: { googleAdsLayer?: IArguments[] } = {};
    vi.stubGlobal('window', win);
    vi.stubGlobal('location', { search });
    vi.stubGlobal('navigator', { globalPrivacyControl: gpc });
    vi.stubGlobal('document', {
      cookie: '',
      createElement: () => ({}),
      head: { appendChild: vi.fn() },
    });
    const sent = () =>
      (win.googleAdsLayer ?? []).filter((c) => c[1] === 'conversion').length;
    return { ...(await import('../googleAds')), sent };
  }

  it('sends one for an action after the tag started', async () => {
    const page = await visit();
    page.startAdTracking(true);
    expect(page.sent()).toBe(0);
    page.trackServerListAction('Server Vote', 'test');
    expect(page.sent()).toBe(1);
  });

  it('holds an action from before the tag started', async () => {
    const page = await visit();
    page.trackServerListAction('Server IP Copy', 'test');
    expect(page.sent()).toBe(0);
    page.startAdTracking(true);
    expect(page.sent()).toBe(1);
  });

  it('sends nothing without an ad click or permission', async () => {
    for (const [options, allowed] of [
      [{ search: '' }, true],
      [{ gpc: true }, true],
      [{}, false],
    ] as const) {
      vi.resetModules();
      const page = await visit(options);
      page.trackServerListAction('Server IP Copy', 'test');
      page.startAdTracking(allowed);
      expect(page.sent()).toBe(0);
    }
  });
});

describe('isFromGoogleAd', () => {
  it('spots a click ID in the landing URL', () => {
    expect(isFromGoogleAd('?gclid=abc', '')).toBe(true);
    expect(isFromGoogleAd('?tag=smp&gbraid=abc', '')).toBe(true);
  });

  it('spots the cookie of an earlier ad click', () => {
    expect(isFromGoogleAd('', 'theme=dark; _gcl_aw=GCL.1.abc')).toBe(true);
  });

  it('ignores empty click IDs', () => {
    expect(isFromGoogleAd('?gclid=', '')).toBe(false);
    expect(isFromGoogleAd('', '_gcl_aw=; theme=dark')).toBe(false);
  });

  it('ignores everyone else', () => {
    expect(isFromGoogleAd('?tag=smp', 'theme=dark')).toBe(false);
    // gtag.js sets this one for every visitor, ad click or not.
    expect(isFromGoogleAd('', '_gcl_au=1.1.123')).toBe(false);
  });
});
