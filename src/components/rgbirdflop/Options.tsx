import { component$, Slot, useContext } from '@qwik.dev/core';
import { inlineTranslate } from 'qwik-speak';
import { rgbStoreContext } from '~/components/rgbirdflop/RGBirdflop';
import { maxColorLength } from './previewText';
import { Label, NumberInput, Toggle } from '@luminescent/ui-qwik';
import SeparatorVertical from 'lucide-icons-qwik/icons/SeparatorVertical';
import Space from 'lucide-icons-qwik/icons/Space';
import Proportions from 'lucide-icons-qwik/icons/Proportions';

export default component$<{ hidden?: boolean }>(({ hidden = false }) => {
  const t = inlineTranslate();
  const rgbStore = useContext(rgbStoreContext);

  return (
    <div
      class={{
        'flex flex-col gap-2 transition-all duration-300': true,
        'pointer-events-none max-h-0 opacity-0': hidden,
        'pointer-events-auto max-h-100 opacity-100': !hidden,
      }}
      id="options"
    >
      <Slot />
      <Label for="prefixsuffix" label={t('rgb.prefixsuffix@@Prefix/Suffix')}>
        <SeparatorVertical size={16} q:slot="before-label" />
        <input
          class="lum-input w-full"
          id="prefixsuffix"
          value={rgbStore.prefixSuffix}
          placeholder={'/nick $t'}
          onInput$={(e, el) => {
            rgbStore.prefixSuffix = el.value;
          }}
        />
      </Label>
      {rgbStore.colorFormat.color != 'MiniMessage' && (
        <Label
          for="colorLength"
          label={t('rgb.colors.charsPer@@Characters per color')}
        >
          <Proportions size={16} q:slot="before-label" />
          <NumberInput
            input
            disabled
            id="colorLength"
            min={1}
            max={maxColorLength(rgbStore.text, rgbStore.colors.length)}
            value={rgbStore.colorLength}
            class="w-full opacity-100!"
            onInput$={(e, el) => (rgbStore.colorLength = Number(el.value))}
          />
        </Label>
      )}
      {rgbStore.colorFormat.color != 'MiniMessage' && (
        <>
          <div class="flex flex-col gap-1">
            <Toggle
              id="trimspaces"
              checked={rgbStore.trimSpaces}
              onChange$={(e, el) => {
                rgbStore.trimSpaces = el.checked;
              }}
            >
              <Space size={16} q:slot="before-label" />
              {t('rgb.colors.trimSpaces.title@@Trim colors from spaces')}
            </Toggle>
            <p class="text-lum-text-secondary text-sm">
              {t(
                "rgb.colors.trimSpaces.description@@Turn this off if you're using empty underlines / strikethroughs"
              )}
            </p>
          </div>
        </>
      )}
    </div>
  );
});
