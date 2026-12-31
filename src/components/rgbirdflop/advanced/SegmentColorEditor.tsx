import {
  $,
  component$,
  useComputed$,
  useContext,
  useOnDocument,
  useSignal,
} from '@qwik.dev/core';
import {
  ButtonContainer,
  ColorPicker,
  Label,
  NumberInput,
} from '@luminescent/ui-qwik';
import { inlineTranslate } from 'qwik-speak';
import {
  getRandomColor,
  rgbColorDefaultsWithColorMode,
  type ColorStop,
} from '@birdflop/rgbirdflop';
import Ban from 'lucide-icons-qwik/icons/Ban';
import Droplet from 'lucide-icons-qwik/icons/Droplet';
import Palette from 'lucide-icons-qwik/icons/Palette';
import Proportions from 'lucide-icons-qwik/icons/Proportions';
import {
  applyStyleToRange,
  styleAtChar,
  type SegmentType,
  rgbSegmentsContext,
} from './rgbSegments';
import {
  restoreSelection,
  selectionContext,
} from '~/components/rgbirdflop/Input';
import { rgbStoreContext } from '~/components/rgbirdflop/RGBirdflop';
import ColorList from '../ColorList';
import ColorMap from '../ColorMap';
import { maxColorLength } from '../previewText';

function ensureGradientColors(colors: ColorStop[]): ColorStop[] {
  if (colors.length >= 2) return colors.map((c) => ({ ...c }));
  const base = colors.length === 1 ? colors[0].hex : '#54daf4';
  return [
    { hex: base, pos: 0 },
    { hex: getRandomColor(), pos: 100 },
  ];
}

export default component$(
  ({ hidden, id = 'text' }: { hidden?: boolean; id?: string }) => {
    const t = inlineTranslate();
    const rgbStore = useContext(rgbStoreContext);
    const rgbSegments = useContext(rgbSegmentsContext);
    const selection = useContext(selectionContext);
    const opened = useSignal(-1);

    const hasSelection = useComputed$(
      () => !!selection.value && selection.value.end > selection.value.start
    );

    const current = useComputed$<SegmentType>(() => {
      if (!selection.value) return rgbColorDefaultsWithColorMode;
      return (
        styleAtChar(rgbSegments.value, selection.value.start) ??
        rgbColorDefaultsWithColorMode
      );
    });

    const selectedText = useComputed$(() =>
      rgbSegments.value
        .map((segment) => segment.text)
        .join('')
        .slice(selection.value?.start ?? 0, selection.value?.end ?? 0)
    );

    useOnDocument(
      'click',
      $((e) => {
        if (
          e.target instanceof HTMLElement &&
          !e.target.closest('#adv-color-popup') &&
          !e.target.closest('#adv-color-list')
        ) {
          opened.value = -1;
        }
      })
    );

    // Writes a uniform color config over the whole selection (formatting flags untouched).
    // The payload is plain serializable data, computed once by the caller.
    const writeConfig = $((partial: Partial<SegmentType>) => {
      if (!selection.value) return;
      const { start, end } = selection.value;
      if (end <= start) return;
      const base =
        styleAtChar(rgbSegments.value, start) ?? rgbColorDefaultsWithColorMode;
      const colorMode = partial.colorMode ?? base.colorMode;
      const colors = (partial.colors ?? base.colors).map((c) => ({ ...c }));
      const gradientType = partial.gradientType ?? base.gradientType;
      const colorLength = Math.min(
        partial.colorLength ?? base.colorLength,
        maxColorLength(selectedText.value, colors.length)
      );
      rgbSegments.value = applyStyleToRange(
        rgbSegments.value,
        start,
        end,
        (s) => {
          s.colorMode = colorMode;
          s.colors = colors.map((c) => ({ ...c }));
          s.gradientType = gradientType;
          s.colorLength = colorLength;
        }
      );
    });

    // Only the mode buttons go back to the text. Doing it for every change would close the
    // color popup, and send the rest of a typed number or color into the text.
    const setMode = $(async (partial: Partial<SegmentType>) => {
      if (!selection.value) return;
      const { start, end } = selection.value;
      await writeConfig(partial);
      await restoreSelection(start, end);
    });

    // The Style panel only renders this when there's a selection; bail out otherwise.
    if (!hasSelection.value) return null;

    const mode = current.value.colorMode;
    const colors = current.value.colors;

    return (
      <div
        class={{
          'flex flex-col gap-2 transition-all duration-200 sm:pointer-events-auto sm:h-auto sm:opacity-100': true,
          'pointer-events-none h-0 opacity-0': hidden,
          'pointer-events-auto opacity-100': !hidden,
        }}
        id={'colorlist' + id}
      >
        {/* Color mode switch */}
        <ButtonContainer class="*:lum-btn-p-1 items-stretch *:justify-center">
          <button
            class={{
              'lum-grad-bg-lum-accent!': mode === 'gradient',
            }}
            onClick$={() =>
              setMode({
                colorMode: 'gradient',
                colors: ensureGradientColors(current.value.colors),
              })
            }
          >
            <Palette size={18} />{' '}
            {mode === 'gradient' && t('rgb.advanced.mode.gradient@@Gradient')}
          </button>
          <button
            class={{
              'lum-grad-bg-lum-accent!': mode === 'solid',
            }}
            onClick$={() =>
              setMode({
                colorMode: 'solid',
                colors: [
                  {
                    hex: current.value.colors[0]?.hex ?? getRandomColor(),
                    pos: 0,
                  },
                ],
              })
            }
          >
            <Droplet size={18} />{' '}
            {mode === 'solid' && t('rgb.advanced.mode.solid@@Solid')}
          </button>
          <button
            class={{
              'lum-grad-bg-lum-accent!': mode === 'none',
            }}
            onClick$={() => setMode({ colorMode: 'none' })}
          >
            <Ban size={18} />{' '}
            {mode === 'none' && t('rgb.advanced.mode.none@@Uncolored')}
          </button>
        </ButtonContainer>

        {mode != 'gradient' && (
          <div class="flex items-center gap-1 py-2 font-semibold">
            <span class="flex flex-1 items-center gap-2">
              <Palette />
              {t('rgb.colors.title@@Colors')}
            </span>
          </div>
        )}

        {mode === 'none' && (
          <p class="text-lum-text-secondary px-1 text-xs">
            {t(
              "rgb.advanced.mode.noneDescription@@These characters keep Minecraft's default color (only formatting is applied)."
            )}
          </p>
        )}

        {mode === 'solid' && (
          <div class="p-2">
            <ColorPicker
              id="adv-solid-picker"
              value={colors[0]?.hex ?? '#ffffff'}
              onInput$={(newColor) =>
                writeConfig({ colors: [{ hex: newColor, pos: 0 }] })
              }
              horizontal
            />
          </div>
        )}

        {mode === 'gradient' && (
          <ColorList
            id={id}
            colors={current.value.colors}
            gradientType={current.value.gradientType}
            textLength={
              selection.value ? selection.value.end - selection.value.start : 1
            }
            onColorsChange$={async (newColors) => {
              await writeConfig({ colors: newColors });
            }}
            onGradientTypeChange$={async (newGradientType) => {
              await writeConfig({ gradientType: newGradientType });
            }}
          >
            <ColorMap
              id={id}
              colors={current.value.colors}
              gradientType={current.value.gradientType}
              onColorsChange$={async (newColors) => {
                await writeConfig({ colors: newColors });
              }}
            />
          </ColorList>
        )}

        {mode === 'gradient' && rgbStore.colorFormat.color != 'MiniMessage' && (
          <Label
            for="colorLength"
            label={t('rgb.colors.charsPer@@Characters per color')}
          >
            <Proportions size={16} q:slot="before-label" />
            <NumberInput
              input
              id="colorLength"
              min={1}
              max={maxColorLength(selectedText.value, colors.length)}
              value={current.value.colorLength}
              class="w-full"
              onBlur$={(_, el) => {
                el.valueAsNumber = current.value.colorLength;
              }}
              onInput$={async (_, el) => {
                const requested = el.valueAsNumber;
                if (!Number.isFinite(requested)) return;
                await writeConfig({
                  colorLength: Math.max(1, Math.trunc(requested)),
                });
              }}
            />
          </Label>
        )}
      </div>
    );
  }
);
