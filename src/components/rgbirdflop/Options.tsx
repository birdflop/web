import { component$, Slot, useContext } from '@qwik.dev/core';
import { inlineTranslate } from 'qwik-speak';
import { rgbStoreContext } from '~/components/rgbirdflop/RGBirdflop';
import { maxColorLength } from './previewText';
import { Label, NumberInput, Toggle } from '@luminescent/ui-qwik';
import SeparatorVertical from 'lucide-icons-qwik/icons/SeparatorVertical';
import Space from 'lucide-icons-qwik/icons/Space';
import Proportions from 'lucide-icons-qwik/icons/Proportions';

export default component$<{
  hidden?: boolean;
  advanced?: boolean;
}>(({ hidden = false, advanced }) => {
  const t = inlineTranslate();
  const rgbStore = useContext(rgbStoreContext);
  const maxLength = maxColorLength(rgbStore.text, rgbStore.colors.length);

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
      {/* Advanced RGB sets this for each part of the text instead. */}
      {!advanced && rgbStore.colorFormat.color != 'MiniMessage' && (
        <Label
          for="colorLength"
          label={t('rgb.colors.charsPer@@Characters per color')}
        >
          <Proportions size={16} q:slot="before-label" />
          <NumberInput
            input
            id="colorLength"
            min={1}
            max={maxLength}
            value={rgbStore.colorLength}
            class="w-full"
            onBlur$={(_, el) => {
              el.valueAsNumber = rgbStore.colorLength;
            }}
            onInput$={(_, el) => {
              const requested = el.valueAsNumber;
              if (!Number.isFinite(requested)) return;
              rgbStore.colorLength = Math.max(
                1,
                Math.min(Math.trunc(requested), maxLength)
              );
            }}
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
