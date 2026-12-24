import { describe, expect, it } from 'vite-plus/test';
import { isFromGoogleAd } from '../googleAds';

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
