import { component$, useContext } from '@qwik.dev/core';
import {
  animTABDefaults,
  generateAnimTABFrames,
  hexToRGB,
  rgbDefaults,
} from '@birdflop/rgbirdflop';
import { EmptyPreview, renderPreviewText, toCSS } from '../preview';
import { previewCharacters } from '../previewText';
import { rgbStoreContext } from '../RGBirdflop';
import { animtabStoreContext } from '~/routes/resources/animtab';
import { RgbPreviewProps } from '../RgbPreview';
import { selectionContext } from '../Input';

interface AnimTABPreviewProps extends RgbPreviewProps {
  animtabStore?: typeof animTABDefaults;
  currentFrameIndex: number;
  showSelection?: boolean;
  framesList?: (string | null)[][];
}

export default component$<AnimTABPreviewProps>(
  ({
    rgbStore: rgbStoreFromProp,
    shadowLength = 4,
    animtabStore: animtabStoreFromProp,
    currentFrameIndex,
    showSelection,
    framesList: framesListProp,
  }) => {
    const rgbStoreFromContext = useContext(rgbStoreContext, rgbDefaults);
    const rgbStore = rgbStoreFromProp || rgbStoreFromContext;
    const animtabStoreFromContext = useContext(
      animtabStoreContext,
      animTABDefaults
    );
    const animtabStore = animtabStoreFromProp || animtabStoreFromContext;
    const selection = useContext(selectionContext, null);

    if (!rgbStore.text || rgbStore.text.trim() === '') return <EmptyPreview />;
    if (rgbStore.colors.length < 1) return rgbStore.text;

    // Use framesList prop if provided, otherwise generate them (fallback)
    const framesList =
      framesListProp ||
      generateAnimTABFrames(
        { ...rgbStore, text: rgbStore.text != '' ? rgbStore.text : 'Birdflop' },
        animtabStore
      ).frames;

    if (!framesList || !framesList[0]) return <EmptyPreview />;
    const colors = framesList[currentFrameIndex % framesList.length];
    if (!colors) return <EmptyPreview />;

    const { characters } = previewCharacters(
      rgbStore.text,
      rgbStore.colorLength
    );
    const styles = colors.map((hex) => {
      if (!hex) return { color: 'inherit' };
      const shadow = hexToRGB(hex).map((c) => Math.round(c * 0.25));
      return {
        color: `#${hex}`,
        textShadow: `${shadowLength}px ${shadowLength}px 0 ${toCSS(shadow)}`,
      };
    });

    return renderPreviewText(
      rgbStore,
      characters.map((char) => ({
        ...char,
        // A full-text animation stores a single color for the entire frame.
        style:
          styles.length === 1
            ? styles[0]
            : (styles[char.bucket] ?? { color: 'inherit' }),
      })),
      showSelection ? selection?.value : undefined
    );
  }
);
