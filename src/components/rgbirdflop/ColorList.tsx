import {
  $,
  component$,
  Slot,
  useComputed$,
  useContext,
  useOnDocument,
  useSignal,
  QRL,
} from '@qwik.dev/core';
import {
  ButtonContainer,
  ColorPicker,
  Dropdown,
  Label,
  NumberInput,
  SelectMenu,
} from '@luminescent/ui-qwik';
import { inlineTranslate } from 'qwik-speak';
import { ShowAllGradientsButton } from './ShowAllGradientsButton';
import {
  getBrightness,
  getRandomColor,
  hexToRGB,
  rgbToHex,
  invertRgbColor,
  GradientType,
  GRADIENT_TYPES,
  ColorStop,
  disperseColors,
} from '@birdflop/rgbirdflop';

import ArrowRightLeft from 'lucide-icons-qwik/icons/ArrowRightLeft';
import Combine from 'lucide-icons-qwik/icons/Combine';
import Copy from 'lucide-icons-qwik/icons/Copy';
import Dices from 'lucide-icons-qwik/icons/Dices';
import Eclipse from 'lucide-icons-qwik/icons/Eclipse';
import GripVertical from 'lucide-icons-qwik/icons/GripVertical';
import MoveHorizontal from 'lucide-icons-qwik/icons/MoveHorizontal';
import Palette from 'lucide-icons-qwik/icons/Palette';
import Shuffle from 'lucide-icons-qwik/icons/Shuffle';
import Trash from 'lucide-icons-qwik/icons/Trash';

import {
  rgbStoreContext,
  showAllGradientsContext,
} from '~/components/rgbirdflop/RGBirdflop';
import { getColors } from './ColorMap';
import { editColorStop, removeColorStop } from '~/util/rgb/colorStops';
import { focusColorPicker, opensColorPicker } from './colorPickerFocus';

const hexRegex = /^#?[0-9A-F]{0,8}$/i;
const hexRegexNoOpacity = /^#?[0-9A-F]{0,6}$/i;

const moveItem = (array: ColorStop[], fromIndex: number, toIndex: number) => {
  const arr = array.map((c) => ({ ...c }));
  const positions = arr.map((item) => item.pos);
  const [movedItem] = arr.splice(fromIndex, 1);
  arr.splice(toIndex, 0, movedItem);
  for (let i = 0; i < arr.length; i++) {
    arr[i].pos = positions[i];
  }
  return arr;
};

type ColorListProps = {
  hidden?: boolean;
  id?: string;
  colors?: ColorStop[];
  gradientType?: GradientType;
  textLength?: number;
  onColorsChange$?: QRL<(colors: ColorStop[]) => void>;
  onGradientTypeChange$?: QRL<(gradientType: GradientType) => void>;
};

export default component$<ColorListProps>((props) => {
  const { hidden, id = 'text' } = props;
  const t = inlineTranslate();
  const rgbStore = useContext(rgbStoreContext);
  const opened = useSignal(-1);
  const pickerTop = useSignal(0);
  const list = useSignal<HTMLDivElement>();
  const popupId = `colorlist${id}-color-popup`;
  const colorsKey = id == 'text' ? 'colors' : 'shadowColors';
  const showAllGradients = useContext(showAllGradientsContext);

  const colors = props.colors ?? getColors(rgbStore, id);
  // The optimizer turns an inline `colors.length` prop into a signal bound to the
  // array instance that existed at render time, so it goes stale as soon as the
  // store swaps in a new array. A computed signal stays subscribed to the store.
  const colorAmount = useComputed$(
    () => (props.colors ?? getColors(rgbStore, id)).length
  );
  const openedPos = useComputed$(() => {
    const stop = (props.colors ?? getColors(rgbStore, id))[opened.value];
    return stop?.pos ?? 0;
  });
  const resolvedGradientType = props.gradientType ?? rgbStore.gradientType;
  const resolvedTextLength = Math.max(
    1,
    props.textLength ?? rgbStore.text.length
  );

  const setColors = $(async (newColors: ColorStop[]) => {
    if (props.onColorsChange$) {
      await props.onColorsChange$(newColors);
    } else {
      rgbStore[colorsKey] = newColors;
    }
  });

  const showPicker = $((index: number) => {
    const row = document.getElementById(`colorlist${id}-color-${index + 1}`);
    if (!row) return;
    pickerTop.value = row.offsetTop;
    opened.value = index;
  });

  const editStop = $(
    async (index: number, patch: { hex: string } | { pos: number }) => {
      const current = props.colors ?? getColors(rgbStore, id);
      const edit = editColorStop(current, index, patch);
      if (!edit) return;
      if (opened.value === index && edit.index !== index) {
        await showPicker(edit.index);
      }
      await setColors(edit.colors);
    }
  );

  const stepPosition = $((delta: number) => {
    const stop = (props.colors ?? getColors(rgbStore, id))[opened.value];
    if (stop) return editStop(opened.value, { pos: stop.pos + delta });
  });

  const draggedIndex = useSignal<number | null>(null);
  const dragOverIndex = useSignal<number | null>(null);

  // Drag tracking lives only for the duration of a drag: listeners are attached
  // on pointerdown and torn down on release, so there is no page-wide
  // pointermove handler when nothing is being dragged.
  const beginDrag = $((index: number) => {
    draggedIndex.value = index;
    dragOverIndex.value = index;

    const container = document.getElementById(`colorlistcolors${id}`);

    const onMove = (e: PointerEvent) => {
      const rows =
        container?.querySelectorAll<HTMLElement>('[data-color-index]');
      if (!rows?.length) return;
      let target = rows.length - 1;
      for (const row of rows) {
        if (e.clientY <= row.getBoundingClientRect().bottom) {
          target = Number(row.dataset.colorIndex);
          break;
        }
      }
      dragOverIndex.value = target;
    };

    const finish = async (commit: boolean) => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onCancel);
      const from = draggedIndex.value;
      const to = dragOverIndex.value;
      draggedIndex.value = null;
      dragOverIndex.value = null;
      if (!commit || from === null || to === null || from === to) return;
      const currentColors = props.colors ?? getColors(rgbStore, id);
      await setColors(moveItem(currentColors, from, to));
    };

    function onUp() {
      void finish(true);
    }
    function onCancel() {
      void finish(false);
    }

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  });

  useOnDocument(
    'pointerdown',
    $((event) => {
      if (
        opened.value >= 0 &&
        event.target instanceof Node &&
        !list.value?.contains(event.target)
      ) {
        opened.value = -1;
      }
    })
  );

  return (
    <div
      class={{
        'flex flex-col gap-2': true,
        'max-sm:hidden': hidden,
      }}
      id={'colorlist' + id}
    >
      <div class="flex items-center gap-2">
        <h3 class="flex flex-1 items-center gap-2 font-semibold">
          <Palette />
          {t('rgb.colors.title@@Colors')}
        </h3>

        <NumberInput
          input
          id={`colorlist${id}-amount`}
          aria-label={t('rgb.colors.title@@Colors')}
          min={1}
          max={resolvedTextLength}
          value={colorAmount.value}
          onBlur$={(_, input) => {
            input.valueAsNumber = colorAmount.value;
          }}
          btnProps={{ class: 'p-1!' }}
          class={{ 'lum-input-p-1 w-full text-sm': true }}
          onInput$={(_, el) => {
            const requested = el.valueAsNumber;
            if (!Number.isFinite(requested)) return;
            const amount = Math.max(
              1,
              Math.min(Math.trunc(requested), resolvedTextLength)
            );
            const currentColors = props.colors ?? getColors(rgbStore, id);
            const newColors = [];
            for (let i = 0; i < amount; i++) {
              if (currentColors[i]) newColors.push(currentColors[i]);
              else
                newColors.push({
                  hex: getRandomColor(),
                  pos: 0, // will be filled in by disperseColors
                });
            }
            void setColors(disperseColors(newColors));
          }}
          onIncrement$={() => {
            const currentColors = props.colors ?? getColors(rgbStore, id);
            if (currentColors.length >= resolvedTextLength) return;
            const newColors = [
              ...currentColors,
              {
                hex: getRandomColor(),
                pos: 0, // will be filled in by disperseColors
              },
            ];
            void setColors(disperseColors(newColors));
          }}
          onDecrement$={() => {
            const currentColors = props.colors ?? getColors(rgbStore, id);
            if (currentColors.length < 2) return;
            const newColors = currentColors.slice(0);
            newColors.pop();
            void setColors(disperseColors(newColors));
          }}
        />
      </div>

      <Slot />

      <ButtonContainer class="[&>button]:justify-center [&>button]:p-1!">
        <button
          onClick$={() => {
            const currentColors = props.colors ?? getColors(rgbStore, id);
            const newColors = currentColors.map((color) => ({
              hex: getRandomColor(),
              pos: color.pos,
            }));
            void setColors(newColors);
          }}
          title={t('rgb.colors.randomize@@Randomize')}
        >
          <Dices size={20} />
        </button>
        {id == 'shadow' && (
          <button
            onClick$={() => {
              void setColors(rgbStore.colors);
            }}
            title={t('rgb.colors.copyFromText@@Copy from text colors')}
          >
            <Combine size={20} />
          </button>
        )}
        <button
          disabled={colors.length < 3}
          onClick$={() => {
            const currentColors = props.colors ?? getColors(rgbStore, id);
            const shuffledColors = currentColors
              .slice(0)
              .sort(() => Math.random() - 0.5);
            const newColors = shuffledColors.map((color, i) => ({
              hex: color.hex,
              pos: currentColors[i].pos,
            }));
            void setColors(newColors);
          }}
          title={t('rgb.colors.shuffle@@Shuffle')}
        >
          <Shuffle size={20} />
        </button>
        <button
          class={{
            'lum-bg-lum-accent!': rgbStore.disperse,
          }}
          onClick$={() => (rgbStore.disperse = !rgbStore.disperse)}
          title={t('rgb.colors.disperse.title@@Disperse')}
        >
          <MoveHorizontal size={20} />
        </button>
        <Dropdown
          id="moreColorOptions"
          align="right"
          class="rounded-lum-1 lum-bg-transparent justify-center! gap-0! p-1.5"
        >
          <button
            class="lum-btn lum-btn-p-2 lum-bg-transparent rounded-lum-1 text-sm"
            onClick$={() => {
              const currentColors = props.colors ?? getColors(rgbStore, id);
              const newColors = currentColors.map((color) => {
                const invertedHex = rgbToHex(
                  invertRgbColor(hexToRGB(color.hex))
                );
                return { ...color, hex: `#${invertedHex}` };
              });
              void setColors(newColors);
            }}
          >
            <Eclipse size={20} />
            {t('rgb.colors.invert@@Invert')}
          </button>
          <button
            class="lum-btn lum-btn-p-2 lum-bg-transparent rounded-lum-1 text-sm"
            onClick$={() => {
              const currentColors = props.colors ?? getColors(rgbStore, id);
              const newColors = currentColors
                .slice()
                .reverse()
                .map((color) => ({ hex: color.hex, pos: 100 - color.pos }));
              void setColors(newColors);
            }}
          >
            <ArrowRightLeft size={20} />
            {t('rgb.colors.reverse@@Reverse')}
          </button>
          <button
            class="lum-btn lum-btn-p-2 lum-bg-transparent rounded-lum-1 text-sm"
            disabled={colors.length >= resolvedTextLength}
            onClick$={() => {
              const currentColors = props.colors ?? getColors(rgbStore, id);
              const newColors = [...currentColors, ...currentColors];
              void setColors(newColors);
            }}
          >
            <Copy size={20} />
            {t('rgb.colors.duplicate@@Duplicate')}
          </button>
        </Dropdown>
        <div class="flex">
          <SelectMenu
            title={t('rgb.colors.gradientType@@Gradient Type')}
            id="gradientType"
            value={resolvedGradientType}
            class="lum-btn-p-1 rounded-lum-1 rounded-r-none text-sm"
            btnProps={{ class: 'lum-btn-p-1' }}
            onChange$={async (e, el) => {
              const value = el.value as GradientType;
              if (props.onGradientTypeChange$) {
                await props.onGradientTypeChange$(value);
              } else {
                rgbStore.gradientType = value;
              }
            }}
            values={GRADIENT_TYPES.map((type) => ({
              name: type,
              value: type,
            }))}
          />
          <ShowAllGradientsButton showAllGradients={showAllGradients} />
        </div>
      </ButtonContainer>

      <div
        class={{
          'relative flex flex-col': true,
          'select-none': draggedIndex.value !== null,
        }}
        id={`colorlistcolors${id}`}
        ref={list}
        onKeyDown$={(event) => {
          if (event.key !== 'Escape' || opened.value < 0) return;
          const input = document.getElementById(
            `colorlist${id}-color-${opened.value + 1}-input`
          );
          opened.value = -1;
          input?.focus({ preventScroll: true });
        }}
        onFocusOut$={(event, element) => {
          if (
            event.relatedTarget instanceof Node &&
            !element.contains(event.relatedTarget)
          )
            opened.value = -1;
        }}
      >
        {colors.map((color, i) => (
          <div
            key={`${i}/${colors.length}`}
            id={`colorlist${id}-color-${i + 1}`}
            data-color-index={i}
            class={{
              'relative flex items-center gap-1 py-1 transition-all duration-200': true,
              'scale-[0.98] opacity-40': draggedIndex.value === i,
            }}
          >
            <div
              class={{
                'bg-lum-accent pointer-events-none absolute right-0 left-0 z-10 h-0.75 rounded-full shadow-[0_0_8px_var(--color-lum-accent)]': true,
                hidden:
                  draggedIndex.value === null || dragOverIndex.value !== i,
                '-top-0.5':
                  draggedIndex.value !== null && draggedIndex.value >= i,
                '-bottom-0.5':
                  draggedIndex.value === null || draggedIndex.value < i,
              }}
            >
              <div class="bg-lum-accent absolute -top-1 -left-1 h-2.75 w-2.75 rounded-full shadow-[0_0_10px_var(--color-lum-accent)]" />
            </div>
            <label
              for={`colorlist${id}-color-${i + 1}-input`}
              class="text-lum-text-secondary w-6 text-center font-mono"
            >
              {i + 1}
            </label>
            <button
              type="button"
              class="lum-btn cursor-grab touch-none rounded-r-sm p-1.5 active:cursor-grabbing"
              preventdefault:pointerdown
              onPointerDown$={(e, el) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                el.setPointerCapture(e.pointerId);
                void beginDrag(i);
              }}
            >
              <GripVertical size={20} />
            </button>
            <input
              id={`colorlist${id}-color-${i + 1}-input`}
              class={{
                'text-gray-400 hover:text-gray-400':
                  getBrightness(hexToRGB(color.hex)) < 126,
                'text-gray-700 hover:text-gray-700':
                  getBrightness(hexToRGB(color.hex)) > 126,
                'lum-input lum-btn-p-1 lum-grad-bg min-w-20 flex-1 rounded-sm font-mono': true,
              }}
              style={`--bg-color: ${color.hex};`}
              value={color.hex}
              onInput$={(e, el) => {
                let hex = el.value.trim();
                if (!hex.startsWith('#')) hex = '#' + hex;
                // lightly check if valid hex color
                const validRegex =
                  id == 'shadow' ? hexRegex : hexRegexNoOpacity;
                if (!validRegex.test(hex)) {
                  el.value = color.hex;
                  return;
                }
                void editStop(i, { hex });
              }}
              aria-label={`${t('rgb.colors.color@@Color')} ${i + 1}`}
              aria-expanded={opened.value === i}
              aria-controls={popupId}
              aria-keyshortcuts="ArrowDown"
              onFocus$={(event) => {
                // Returning from the popup with Escape shouldn't reopen it.
                if (
                  event.relatedTarget instanceof Node &&
                  document
                    .getElementById(popupId)
                    ?.contains(event.relatedTarget)
                )
                  return;
                void showPicker(i);
              }}
              onClick$={() => showPicker(i)}
              onKeyDown$={async (event, input) => {
                if (!opensColorPicker(event)) return;
                await showPicker(i);
                focusColorPicker(input, popupId);
              }}
            />
            <button
              type="button"
              disabled={colorAmount.value <= 1}
              aria-label={`${t('rgb.presets.remove@@Remove')} ${t('rgb.colors.color@@Color')} ${i + 1}`}
              class="lum-btn lum-grad-bg-red hover:lum-bg-red rounded-l-sm p-1.5"
              onClick$={() => {
                const currentColors = props.colors ?? getColors(rgbStore, id);
                const next = removeColorStop(currentColors, i);
                if (!next) return;
                opened.value = -1;
                void setColors(next);
              }}
            >
              <Trash size={20} />
            </button>
          </div>
        ))}
        <div
          id={popupId}
          role="group"
          aria-label={t('rgb.colors.color@@Color')}
          stoppropagation:mousedown
          stoppropagation:click
          class={{
            flex: opened.value >= 0 && opened.value < colorAmount.value,
            hidden: opened.value < 0 || opened.value >= colorAmount.value,
            'absolute top-[calc(var(--popup-top)+2.4rem)] left-0 z-10 w-full max-w-80 flex-col gap-2 sm:top-(--popup-top) sm:left-full sm:w-max sm:max-w-none': true,
            'animate-in fade-in slide-in-from-top-2': true,
          }}
          style={{
            '--lum-border-radius': '1rem',
            '--popup-top': `${pickerTop.value}px`,
          }}
        >
          <ColorPicker
            id={`colorlist${id}-color-picker`}
            class="max-sm:flex! max-sm:flex-col! max-sm:items-center!"
            value={colors[opened.value]?.hex}
            onInput$={(hex) => editStop(opened.value, { hex })}
            showInput={false}
            horizontal
            opacity={id == 'shadow'}
          />
          <div class="lum-card flex flex-col justify-evenly gap-1 p-2">
            <Label
              for={`colorlist${id}-color-pos`}
              label={`${t('rgb.colors.position@@Position')} (%)`}
            >
              <MoveHorizontal size={16} q:slot="before-label" />
              <NumberInput
                input
                id={`colorlist${id}-color-pos`}
                min={0}
                max={100}
                step={0.001}
                value={openedPos.value}
                onBlur$={(_, input) => {
                  input.valueAsNumber = openedPos.value;
                }}
                onInput$={(_, el) =>
                  editStop(opened.value, { pos: el.valueAsNumber })
                }
                onIncrement$={() => stepPosition(1)}
                onDecrement$={() => stepPosition(-1)}
              />
            </Label>
          </div>
        </div>
      </div>
    </div>
  );
});
