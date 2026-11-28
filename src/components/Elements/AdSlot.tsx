import {
  component$,
  PropsOf,
  useSignal,
  useVisibleTask$,
} from '@qwik.dev/core';
import GoogleAd, { ADSENSE_SLOTS } from '~/components/Elements/GoogleAd';
import HostingAd, {
  AD_VARIANTS,
  AdVariantKey,
} from '~/components/Elements/HostingAd';
import { useRegion } from '~/routes/layout';

export const AD_VARIANT_STORAGE_KEY = 'rgb-ad-variant';

interface AdSlotProps extends PropsOf<'div'> {
  position: keyof typeof ADSENSE_SLOTS;
}

/**
 * One ad position: a Google AdSense unit where the visitor's region allows it
 * without a consent popup and the position has a slot ID, otherwise
 * Birdflop's own hosting ad.
 */
export default component$<AdSlotProps>(({ position, ...props }) => {
  const region = useRegion().value;
  const showGoogle = region.adsenseAllowed && !!ADSENSE_SLOTS[position];
  const variant = useSignal<AdVariantKey | null>(null);

  // Pick a sticky Birdflop ad variant per visitor
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    () => {
      if (showGoogle) return;
      try {
        const stored = localStorage.getItem(
          AD_VARIANT_STORAGE_KEY
        ) as AdVariantKey | null;
        if (stored && AD_VARIANTS[stored]) {
          variant.value = stored;
          return;
        }
        const keys = Object.keys(AD_VARIANTS) as AdVariantKey[];
        const chosen = keys[Math.floor(Math.random() * keys.length)];
        variant.value = chosen;
        localStorage.setItem(AD_VARIANT_STORAGE_KEY, chosen);
      } catch (err) {
        console.warn('Ad variant selection failed', err);
      }
    },
    { strategy: 'document-ready' }
  );

  if (showGoogle) return <GoogleAd position={position} class={props.class} />;
  return (
    variant.value && (
      <HostingAd
        variant={variant.value}
        position={position}
        class={props.class}
      />
    )
  );
});
