import { GRADIENT_TYPES, rgbDefaults } from '@birdflop/rgbirdflop';
import { component$, useContext } from '@qwik.dev/core';
import { rgbStoreContext } from './RGBirdflop';
import RgbPreview, { type RgbPreviewProps } from './RgbPreview';

export default component$<RgbPreviewProps>((props) => {
  const rgbStore = useContext(rgbStoreContext, props.rgbStore || rgbDefaults);

  return GRADIENT_TYPES.map((gradientType) => {
    const isActive = rgbStore.gradientType === gradientType;
    return (
      <span key={gradientType} class="flex items-center gap-2">
        <button
          type="button"
          class={{
            'lum-btn-p-1 rounded-lum min-w-15 cursor-pointer text-center text-[10px] transition-colors': true,
            'text-lum-text lum-grad-bg-lum-input-bg': isActive,
            'text-gray-400 hover:text-gray-200': !isActive,
          }}
          onClick$={() => {
            rgbStore.gradientType = gradientType;
          }}
        >
          {gradientType}
        </button>
        <span class="flex-1">
          <RgbPreview {...props} gradientType={gradientType} />
        </span>
      </span>
    );
  });
});
