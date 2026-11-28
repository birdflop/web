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

interface GoogleAdProps extends PropsOf<'div'> {
  position: keyof typeof ADSENSE_SLOTS;
}

/**
 * A single AdSense display unit. Only render this for visitors whose region
 * allows ads without a consent popup (see `useRegion().value.adsenseAllowed`);
 * the AdSense script is loaded on demand, so it never reaches anyone else.
 */
export default component$<GoogleAdProps>(({ position, ...props }) => {
  const wrapperRef = useSignal<HTMLDivElement>();
  const insRef = useSignal<HTMLModElement>();
  const shown = useSignal(false);

  // Only create the <ins> when this position is actually displayed at the
  // current breakpoint. adsbygoogle.push() fills the first unfilled <ins> in
  // the document, so a hidden one would swallow the ad meant for a visible one.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    const wrapper = wrapperRef.value;
    if (!wrapper || getComputedStyle(wrapper).display === 'none') return;

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
      document.head.appendChild(script);
    }
    shown.value = true;
  });

  // Request an ad once the <ins> is in the DOM, exactly once per element.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ track }) => {
    track(() => shown.value);
    const ins = insRef.value;
    if (!ins || ins.getAttribute('data-adsbygoogle-status')) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (err) {
      console.warn('AdSense push failed', err);
    }
  });

  return (
    <div
      ref={wrapperRef}
      class={{
        'hidden justify-center 2xl:flex': position === 'Left',
        '3xl:flex hidden justify-center': position === 'Right',
        'flex justify-center': position === 'Horizontal',
        ...getClassObject(props.class),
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
