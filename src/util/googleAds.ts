const GOOGLE_ADS_ID = 'AW-11483620641';
/** The "Server list: IP copied or vote" conversion action in the Ad Grants account. */
const SERVER_LIST_CONVERSION = `${GOOGLE_ADS_ID}/dFNQCMv9qNMdEKHK6OMq`;

/**
 * A queue of our own rather than the shared `dataLayer`, so that it only exists
 * once we have started the tag.
 */
const LAYER = 'googleAdsLayer';

declare global {
  interface Window {
    googleAdsLayer?: unknown[];
  }
}

/** Queues a gtag command. gtag.js only reads `arguments` objects, not arrays. */
function gtag(..._command: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  window.googleAdsLayer?.push(arguments);
}

/**
 * True when the visitor landed from one of our Google ads, now or on an earlier
 * visit (gtag.js keeps the click ID in a `_gcl_*` cookie).
 */
export function isFromGoogleAd(search: string, cookie: string): boolean {
  const params = new URLSearchParams(search);
  return (
    ['gclid', 'gbraid', 'wbraid'].some((name) => params.get(name)) ||
    /(?:^|;\s*)_gcl_(?:aw|gb)=[^;\s]/.test(cookie)
  );
}

/**
 * Loads the Google Ads tag for visitors who came from an ad, since a conversion
 * without an ad click counts for nothing. It has to run on the landing page,
 * while the click ID is still in the URL.
 *
 * `allowed` is false where Google cookies need consent first (see region.ts).
 */
export function startAdTracking(allowed: boolean) {
  if (!allowed || window.googleAdsLayer) return;
  const { globalPrivacyControl } = navigator as Navigator & {
    globalPrivacyControl?: boolean;
  };
  if (globalPrivacyControl) return;
  if (!isFromGoogleAd(location.search, document.cookie)) return;

  window.googleAdsLayer = [];
  gtag('set', 'allow_ad_personalization_signals', false);
  gtag('js', new Date());
  gtag('config', GOOGLE_ADS_ID);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}&l=${LAYER}`;
  document.head.appendChild(script);

  if (conversionPending) sendConversion();
}

/** Set when a visitor acts before the page has finished loading the tag. */
let conversionPending = false;

function sendConversion() {
  gtag('event', 'conversion', { send_to: SERVER_LIST_CONVERSION });
}

/**
 * Records that a visitor found a server they want: an Umami event for everyone,
 * and a Google Ads conversion when they came from an ad.
 */
export function trackServerListAction(
  event: 'Server IP Copy' | 'Server Vote',
  server: string
) {
  window.umami?.track(event, { server });
  if (window.googleAdsLayer) sendConversion();
  else conversionPending = true;
}
