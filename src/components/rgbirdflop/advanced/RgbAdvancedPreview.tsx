import {
  ColorGradient,
  getRGBColorStop,
  hexToRGB,
  sortColors,
  rgbDefaults,
} from '@birdflop/rgbirdflop';
import type { Signal } from '@qwik.dev/core';
import { component$, useContext, useSignal } from '@qwik.dev/core';
import { selectionContext } from '../Input';
import { EmptyPreview, renderPreviewText, toCSS } from '../preview';
import { previewCharacters } from '../previewText';
import { rgbStoreContext } from '../RGBirdflop';
import { rgbSegmentsContext, type SegmentType } from './rgbSegments';

interface AdvancedRgbPreviewProps {
  rgbStore?: typeof rgbDefaults;
  rgbSegments?: Signal<SegmentType[]>;
  shadowLength?: number;
  showSelection?: boolean;
}

/**
 * Render the segmented preview as styled spans, mapping each character to its own
 * span for custom selection highlighting and precise custom cursor placement.
 */
export default component$<AdvancedRgbPreviewProps>(
  ({
    rgbStore: rgbStoreFromProp,
    rgbSegments: rgbSegmentsFromProp,
    showSelection,
  }) => {
    const rgbStoreFromContext = useContext(rgbStoreContext, rgbDefaults);
    const rgbStore = rgbStoreFromProp || rgbStoreFromContext;
    const rgbSegmentsFromContext = useContext(
      rgbSegmentsContext,
      useSignal([])
    );
    const rgbSegments = rgbSegmentsFromProp || rgbSegmentsFromContext;
    const selection = useContext(selectionContext, null);

    if (!rgbStore.text || rgbStore.text.trim() === '') return <EmptyPreview />;
    if (rgbStore.colors.length < 1) return rgbStore.text;

    let charOffset = 0;
    const spans = rgbSegments.value.flatMap((seg) => {
      if (!seg.text) return [];
      const { characters, bucketCount } = previewCharacters(
        seg.text,
        seg.colorLength,
        charOffset
      );
      charOffset += seg.text.length;
      if (seg.colorMode === 'gradient' && seg.colors.length > 0) {
        const gradient = new ColorGradient(
          sortColors(seg.colors).map(getRGBColorStop),
          bucketCount,
          seg.gradientType
        );
        const styles = Array.from({ length: bucketCount }, () => ({
          color: toCSS(gradient.next()),
        }));
        return characters.map((char) => ({
          ...char,
          style: styles[char.bucket],
        }));
      }
      const color =
        seg.colorMode === 'solid' && seg.colors.length
          ? toCSS(hexToRGB(seg.colors[0].hex))
          : 'inherit';
      return characters.map((char) => ({ ...char, style: { color } }));
    });

    return renderPreviewText(
      rgbStore,
      spans,
      showSelection ? selection?.value : undefined
    );
  }
);
