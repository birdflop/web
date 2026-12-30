import {
  rgbDefaults,
  ColorGradient,
  sortColors,
  hexToRGB,
  getShadowColors,
  type GradientType,
} from '@birdflop/rgbirdflop';
import { component$, useContext } from '@qwik.dev/core';
import { rgbStoreContext } from './RGBirdflop';
import { selectionContext } from './Input';
import { EmptyPreview, renderPreviewText, toCSS } from './preview';
import { previewCharacters } from './previewText';

export interface RgbPreviewProps {
  rgbStore?: typeof rgbDefaults;
  gradientType?: GradientType;
  shadowLength?: number;
  showSelection?: boolean;
}

export default component$<RgbPreviewProps>(
  ({
    rgbStore: rgbStoreFromProp,
    gradientType: gradientTypeOverride,
    shadowLength = 4,
    showSelection,
  }) => {
    const rgbStoreFromContext = useContext(rgbStoreContext, rgbDefaults);
    const rgbStore = rgbStoreFromProp || rgbStoreFromContext;
    const selection = useContext(selectionContext, null);

    if (!rgbStore.text || rgbStore.text.trim() === '') return <EmptyPreview />;
    if (rgbStore.colors.length < 1) return rgbStore.text;

    const { characters, bucketCount } = previewCharacters(
      rgbStore.text,
      rgbStore.colorLength
    );
    const resolvedGradientType = gradientTypeOverride ?? rgbStore.gradientType;

    const colorsRGB = sortColors(rgbStore.colors).map((color) => ({
      rgb: hexToRGB(color.hex),
      pos: color.pos,
    }));
    const shadowColorsRGB = sortColors(getShadowColors(rgbStore)).map(
      (color) => ({
        rgb: hexToRGB(color.hex),
        pos: color.pos,
      })
    );

    const gradient = new ColorGradient(
      colorsRGB,
      bucketCount,
      resolvedGradientType
    );
    const shadowGradient = new ColorGradient(shadowColorsRGB, bucketCount);

    const styles = Array.from({ length: bucketCount }, () => {
      const color = toCSS(gradient.next());
      const shadow = shadowGradient.next();
      return {
        color,
        ...(shadow && {
          textShadow: `${shadowLength}px ${shadowLength}px 0 ${toCSS(shadow)}`,
        }),
      };
    });
    return renderPreviewText(
      rgbStore,
      characters.map((char) => ({ ...char, style: styles[char.bucket] })),
      showSelection ? selection?.value : undefined
    );
  }
);
