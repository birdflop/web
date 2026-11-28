import {
  component$,
  PropsOf,
  useSignal,
  useVisibleTask$,
} from '@qwik.dev/core';
import { getClassObject } from '@luminescent/ui-qwik';

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
  }
}

export const ADSENSE_CLIENT = 'ca-pub-8716785491986947';

/**
 * Responsive display ad units from AdSense → Ads → By ad unit
 * (rgb-left, rgb-right, rgb-horizontal).
 * A position with an empty slot falls back to the Birdflop HostingAd.
 */
export const ADSENSE_SLOTS: Record<'Left' | 'Right' | 'Horizontal', string> = {
  Left: '5544751854',
  Right: '5341058520',
  Horizontal: '6734031241',
};

const SCRIPT_ID = 'adsbygoogle-js';

function loadAdSenseScript() {
  if (document.getElementById(SCRIPT_ID)) return;
  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  document.head.appendChild(script);
}

interface GoogleAdProps extends PropsOf<'div'> {
  position: keyof typeof ADSENSE_SLOTS;
}

/**
 * A single AdSense display unit. Only render this for visitors whose region
 * allows ads without a consent popup (see `useRegion().value.adsenseAllowed`);
 * the AdSense script is loaded on demand, so it never reaches anyone else.
 * If Google has no ad to show, the whole spot is hidden.
 */
export default component$<GoogleAdProps>(({ position, ...props }) => {
  const wrapperRef = useSignal<HTMLDivElement>();
  const insRef = useSignal<HTMLModElement>();
  const shown = useSignal(false);
  const unfilled = useSignal(false);

  // Only mount the <ins> while this position is displayed at the current
  // breakpoint, and unmount it again if a resize hides it. adsbygoogle.push()
  // fills the first unprocessed <ins> in the document, so a hidden one would
  // swallow the ad meant for a visible one.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    ({ cleanup }) => {
      const wrapper = wrapperRef.value;
      if (!wrapper) return;

      const update = () => {
        if (unfilled.value) return;
        const visible = getComputedStyle(wrapper).display !== 'none';
        if (visible && !shown.value) {
          loadAdSenseScript();
          shown.value = true;
        } else if (!visible && shown.value) {
          shown.value = false;
        }
      };

      update();
      window.addEventListener('resize', update);
      cleanup(() => window.removeEventListener('resize', update));
    },
    { strategy: 'document-ready' }
  );

  // Request an ad once each <ins> element exists, and hide the spot if Google
  // reports it unfilled. Tracking the ref (not `shown`) guarantees the element
  // is in the DOM when this runs.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    ({ track, cleanup }) => {
      const ins = track(() => insRef.value);
      if (!ins || !ins.isConnected) return;

      if (!ins.getAttribute('data-adsbygoogle-status')) {
        try {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch (err) {
          console.warn('AdSense push failed', err);
        }
      }

      const checkStatus = () => {
        if (ins.getAttribute('data-ad-status') === 'unfilled') {
          unfilled.value = true;
        }
      };
      checkStatus();
      const observer = new MutationObserver(checkStatus);
      observer.observe(ins, {
        attributes: true,
        attributeFilter: ['data-ad-status'],
      });
      cleanup(() => observer.disconnect());
    },
    { strategy: 'document-ready' }
  );

  return (
    <div
      ref={wrapperRef}
      class={{
        'hidden justify-center 2xl:flex': position === 'Left',
        '3xl:flex hidden justify-center': position === 'Right',
        'flex justify-center': position === 'Horizontal',
        ...getClassObject(props.class),
        'hidden!': unfilled.value,
      }}
    >
      <div
        class={{
          'sticky top-24': true,
          'h-144 w-96 shrink-0': position !== 'Horizontal',
          'w-full': position === 'Horizontal',
        }}
      >
        {shown.value && (
          <ins
            ref={insRef}
            class="adsbygoogle"
            style={{ display: 'block', width: '100%', height: '100%' }}
            data-ad-client={ADSENSE_CLIENT}
            data-ad-slot={ADSENSE_SLOTS[position]}
            data-ad-format="auto"
            data-full-width-responsive={
              position === 'Horizontal' ? 'true' : undefined
            }
          />
        )}
      </div>
    </div>
  );
});
