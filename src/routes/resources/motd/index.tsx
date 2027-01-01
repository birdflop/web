/* oxlint-disable qwik/jsx-img */
import {
  $,
  component$,
  useSignal,
  useStore,
  useVisibleTask$,
  useOnDocument,
} from '@qwik.dev/core';
import type { QRL, Signal } from '@qwik.dev/core';
import { inlineTranslate } from 'qwik-speak';
import {
  ColorPicker,
  Label,
  NumberInput,
  SelectMenu,
} from '@luminescent/ui-qwik';
import AlignCenter from 'lucide-icons-qwik/icons/AlignCenter';
import Eraser from 'lucide-icons-qwik/icons/Eraser';
import ImageUp from 'lucide-icons-qwik/icons/ImageUp';
import MessageSquare from 'lucide-icons-qwik/icons/MessageSquare';
import Trash2 from 'lucide-icons-qwik/icons/Trash2';
import { getBrightness, hexToRGB } from '@birdflop/rgbirdflop';
import { defaultDescription, generateHead } from '~/root';
import {
  centerMotdLine,
  generateMotdOutput,
  MC_COLORS,
  MC_FORMATS,
  type MotdFormat,
} from '~/util/motd';
import { renderMotdLine } from '~/components/Elements/MotdText';
import Output from '~/components/Elements/Output';
import { MotdPreviewCard } from '~/components/Elements/MotdPreviewCard';
import darkBackgrounds, {
  lightBackgrounds,
} from '~/components/Elements/Background';
import { obfuscateText } from '~/util/rgb/obfuscator';
import {
  focusColorPicker,
  opensColorPicker,
} from '~/components/rgbirdflop/colorPickerFocus';
import { getFormattingClasses } from '~/components/rgbirdflop/preview';

const createImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

type LineField = 'line1' | 'line2';

interface MotdLineInputProps {
  field: LineField;
  label: string;
  centerLabel: string;
  value: string;
  inputRef: Signal<HTMLTextAreaElement | undefined>;
  onValue$: QRL<(field: LineField, value: string) => void>;
  onCaret$: QRL<(field: LineField, el: HTMLTextAreaElement) => void>;
  onCenter$: QRL<(field: LineField) => void>;
}

const MotdLineInput = component$<MotdLineInputProps>(
  ({
    field,
    label,
    centerLabel,
    value,
    inputRef,
    onValue$,
    onCaret$,
    onCenter$,
  }) => (
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between gap-2">
        <label for={field} class="text-lum-text-secondary text-sm">
          {label}
        </label>
        <button
          type="button"
          class="lum-btn lum-btn-p-1 lum-bg-lum-input-bg/50 hover:lum-bg-lum-input-bg text-xs"
          title={centerLabel}
          onClick$={() => onCenter$(field)}
        >
          <AlignCenter size={14} />
          {centerLabel}
        </button>
      </div>
      <textarea
        ref={inputRef}
        id={field}
        rows={1}
        spellcheck={false}
        class="lum-input w-full resize-none font-mono"
        value={value}
        onInput$={(e, el) => onValue$(field, el.value)}
        onFocus$={(e, el) => onCaret$(field, el)}
        onClick$={(e, el) => onCaret$(field, el)}
        onKeyUp$={(e, el) => onCaret$(field, el)}
        onKeyDown$={(e, el) => onCaret$(field, el)}
        onSelect$={(e, el) => onCaret$(field, el)}
      />
    </div>
  )
);

export default component$(() => {
  const t = inlineTranslate();

  const store = useStore({
    line1: '&6&lEpic Network &7| &eSurvival',
    line2: '&aNow on &b1.21 &7- &dgg.example.com',
    icon: '',
    format: 'properties' as MotdFormat,
    // Preview-only settings (not part of the MOTD itself).
    label: 'Minecraft Server',
    playersOnline: 42,
    playersMax: 100,
  });

  // Tracks where in which line the formatting toolbar should insert codes.
  const line1Ref = useSignal<HTMLTextAreaElement>();
  const line2Ref = useSignal<HTMLTextAreaElement>();
  const active = useStore({
    field: 'line1' as 'line1' | 'line2',
    start: 0,
    end: 0,
  });

  const trackCaret = $((field: 'line1' | 'line2', el: HTMLTextAreaElement) => {
    active.field = field;
    active.start = el.selectionStart ?? el.value.length;
    active.end = el.selectionEnd ?? el.value.length;
  });

  const insertCode = $((code: string) => {
    const field = active.field;
    const ref = field === 'line1' ? line1Ref.value : line2Ref.value;
    const text = store[field];
    const start = Math.min(active.start, text.length);
    const end = Math.min(active.end, text.length);
    store[field] = text.slice(0, start) + code + text.slice(end);
    const pos = start + code.length;
    active.start = pos;
    active.end = pos;
    requestAnimationFrame(() => {
      if (ref) {
        ref.focus();
        ref.setSelectionRange(pos, pos);
      }
    });
  });

  const handleIcon = $(async (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await createImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      // Center-crop to a square so the icon isn't distorted, then scale to 64x64.
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 64, 64);
      store.icon = canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  });

  // Animate obfuscated (&k) text by scrambling characters, like Minecraft does.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$((taskCtx) => {
    const id = setInterval(() => {
      document.querySelectorAll<HTMLElement>('.motd-obf').forEach((el) => {
        const original = el.getAttribute('data-obf') ?? el.textContent ?? '';
        el.textContent = obfuscateText(original);
      });
    }, 70);
    taskCtx.cleanup(() => clearInterval(id));
  });

  const output = generateMotdOutput(store.line1, store.line2, store.format);

  const setLine = $((field: LineField, value: string) => {
    store[field] = value;
  });

  const centerLine = $((field: LineField) => {
    store[field] = centerMotdLine(store[field]);
  });

  const customColor = useSignal('#54daf4');
  const opened = useSignal(false);

  const colorField = useSignal<HTMLInputElement>();
  const colorContainer = useSignal<HTMLDivElement>();
  const popupId = 'motd-custom-color-popup';
  useOnDocument(
    'pointerdown',
    $((event) => {
      if (
        event.target instanceof Node &&
        !colorContainer.value?.contains(event.target)
      )
        opened.value = false;
    })
  );
  const Backgrounds = [...darkBackgrounds, ...lightBackgrounds];
  const Background =
    Backgrounds[Math.floor(Math.random() * Backgrounds.length)];

  return (
    <section class="page-container">
      <h1 class="page-title">
        <MessageSquare size={32} />
        {t('motd.title@@MOTD Designer')}
      </h1>
      <p class="page-intro mb-6">
        {t(
          "motd.description@@Design your server's message of the day with colors, formatting, and a favicon, then copy it straight into server.properties."
        )}
      </p>
      {/* Live server-list preview */}
      <p class="text-lum-text-secondary mb-2 text-sm">
        {t('motd.preview.label@@Preview')}
      </p>
      <div
        class="rounded-lum relative mb-6 flex justify-center overflow-hidden p-4"
        id="motd-preview"
      >
        <Background
          width={1920}
          height={1080}
          class="rounded-lum absolute inset-0 h-full w-full scale-105 object-cover blur-sm"
          id="bg"
          alt="background"
        />
        <MotdPreviewCard
          class="relative z-10 w-full max-w-2xl"
          icon={store.icon}
          label={store.label}
          playersOnline={store.playersOnline}
          playersMax={store.playersMax}
        >
          <div class="text-lg leading-none whitespace-pre">
            {renderMotdLine(store.line1)}
          </div>
          <div class="text-lg leading-none whitespace-pre">
            {renderMotdLine(store.line2)}
          </div>
        </MotdPreviewCard>
      </div>
      <div class="flex flex-col gap-6 lg:flex-row">
        {/* Editor */}
        <div class="flex flex-1 flex-col gap-4">
          {/* Color palette */}
          <div class="flex flex-col gap-2">
            <p class="text-lum-text-secondary text-sm">
              {t('motd.colors@@Colors')}
            </p>
            <div class="relative flex flex-wrap gap-1" id="motd-colors">
              {MC_COLORS.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  title={`${c.name} (&${c.code})`}
                  onClick$={() => insertCode(`&${c.code}`)}
                  class="h-8 w-8 rounded-md border border-white/20 transition-transform hover:scale-110"
                  style={{ background: c.hex }}
                />
              ))}
              <div
                class="flex items-center gap-1"
                id="motd-custom-color-container"
                ref={colorContainer}
                onKeyDown$={(event) => {
                  if (event.key !== 'Escape' || !opened.value) return;
                  opened.value = false;
                  colorField.value?.focus({ preventScroll: true });
                }}
                onFocusOut$={(event, container) => {
                  if (
                    event.relatedTarget instanceof Node &&
                    !container.contains(event.relatedTarget)
                  )
                    opened.value = false;
                }}
              >
                <input
                  ref={colorField}
                  aria-label={`${t('rgb.colors.color@@Color')} (hex)`}
                  aria-controls={popupId}
                  aria-expanded={opened.value}
                  aria-keyshortcuts="ArrowDown"
                  id="motd-custom-color-input"
                  class={{
                    'text-gray-400 hover:text-gray-400':
                      getBrightness(hexToRGB(customColor.value)) < 126,
                    'text-gray-700 hover:text-gray-700':
                      getBrightness(hexToRGB(customColor.value)) > 126,
                    'lum-input lum-btn-p-1 lum-grad-bg h-8 w-24 rounded-md text-center font-mono text-xs': true,
                  }}
                  style={`--bg-color: ${customColor.value};`}
                  value={customColor.value}
                  onInput$={(e, el) => {
                    let hex = el.value.trim();
                    if (!hex.startsWith('#')) hex = '#' + hex;
                    const hexRegexNoOpacity = /^#?[0-9A-F]{0,6}$/i;
                    if (!hexRegexNoOpacity.test(hex)) {
                      el.value = customColor.value;
                      return;
                    }
                    customColor.value = hex;
                  }}
                  onFocus$={(event) => {
                    if (
                      event.relatedTarget instanceof Node &&
                      colorContainer.value?.contains(event.relatedTarget)
                    )
                      return;
                    opened.value = true;
                  }}
                  onClick$={() => (opened.value = true)}
                  onKeyDown$={(event, input) => {
                    if (!opensColorPicker(event)) return;
                    opened.value = true;
                    focusColorPicker(input, popupId);
                  }}
                />
                <button
                  type="button"
                  class="lum-btn lum-bg-blue/40 hover:lum-bg-blue h-8 p-1 text-xs"
                  onClick$={() =>
                    insertCode(`&${customColor.value.toUpperCase()}`)
                  }
                >
                  + Hex
                </button>

                <div
                  id={popupId}
                  role="group"
                  aria-label={t('motd.colors@@Colors')}
                  stoppropagation:mousedown
                  stoppropagation:click
                  class={{
                    flex: opened.value,
                    hidden: !opened.value,
                    'absolute top-full right-0 z-10 mt-2 w-full max-w-80 flex-col gap-2 sm:w-max sm:max-w-none': true,
                    'animate-in fade-in slide-in-from-top-2': true,
                  }}
                  style={{
                    '--lum-border-radius': '1rem',
                  }}
                >
                  <ColorPicker
                    id="motd-custom-color-picker"
                    class="max-sm:flex! max-sm:flex-col! max-sm:items-center!"
                    value={customColor.value}
                    onInput$={(newColor) => {
                      customColor.value = newColor;
                    }}
                    showInput={false}
                    horizontal
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Formatting */}
          <div class="flex flex-col gap-2">
            <span class="text-lum-text-secondary text-sm">
              {t('motd.formatting@@Formatting')}
            </span>
            <div class="flex flex-wrap gap-1">
              {MC_FORMATS.map((f) => (
                <button
                  key={f.code}
                  type="button"
                  onClick$={() => insertCode(`&${f.code}`)}
                  class={{
                    'lum-btn lum-bg-lum-input-bg/50 hover:lum-bg-lum-input-bg px-3 py-1.5 text-sm': true,
                    ...getFormattingClasses({
                      bold: f.code === 'l',
                      italic: f.code === 'o',
                      underline: f.code === 'n',
                      strikethrough: f.code === 'm',
                      obfuscate: f.code === 'k',
                    }),
                  }}
                >
                  {f.code === 'r' ? <Eraser size={16} /> : null}
                  {f.name}{' '}
                  <span class="text-lum-text-secondary">&amp;{f.code}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Line inputs */}
          <MotdLineInput
            field="line1"
            label={t('motd.line1@@First line')}
            centerLabel={t('motd.center@@Center')}
            value={store.line1}
            inputRef={line1Ref}
            onValue$={setLine}
            onCaret$={trackCaret}
            onCenter$={centerLine}
          />
          <MotdLineInput
            field="line2"
            label={t('motd.line2@@Second line')}
            centerLabel={t('motd.center@@Center')}
            value={store.line2}
            inputRef={line2Ref}
            onValue$={setLine}
            onCaret$={trackCaret}
            onCenter$={centerLine}
          />

          {/* Favicon */}
          <div class="flex flex-col gap-2">
            <span class="text-lum-text-secondary text-sm">
              {t('motd.favicon@@Server icon (favicon)')}
            </span>
            <div class="flex items-center gap-3" id="motd-icon">
              <label class="lum-btn lum-bg-blue/40 hover:lum-bg-blue focus-within:outline-lum-accent cursor-pointer focus-within:outline-2">
                <ImageUp size={20} />
                {t('motd.favicon.upload@@Upload image')}
                <input
                  type="file"
                  accept="image/*"
                  class="sr-only"
                  onChange$={async (e, el) => {
                    await handleIcon(el.files?.[0]);
                    // So picking the same file again still counts as a change.
                    el.value = '';
                  }}
                />
              </label>
              {store.icon && (
                <>
                  <a
                    class="lum-btn lum-bg-green/40 hover:lum-bg-green"
                    href={store.icon}
                    download="server-icon.png"
                  >
                    {t('motd.favicon.download@@Download server-icon.png')}
                  </a>
                  <button
                    type="button"
                    class="lum-btn lum-bg-red/40 hover:lum-bg-red"
                    onClick$={() => {
                      store.icon = '';
                    }}
                  >
                    <Trash2 size={18} />
                  </button>
                </>
              )}
            </div>
            <p class="text-lum-text-secondary text-xs">
              {t(
                "motd.favicon.help@@Any image works — it's cropped to a square and resized to 64×64. Place the downloaded server-icon.png in your server's root folder."
              )}
            </p>
          </div>
        </div>

        {/* Output + preview settings */}
        <div class="flex flex-1 flex-col gap-4">
          <Output value={output}>
            <SelectMenu
              q:slot="label"
              id="format"
              class="w-full"
              value={store.format}
              onChange$={(e, el) => {
                store.format = el.value as MotdFormat;
              }}
              values={[
                { name: 'server.properties', value: 'properties' },
                {
                  name: t('motd.output.section@@Section signs (§)'),
                  value: 'section',
                },
                { name: t('motd.output.amp@@Ampersand (&)'), value: 'amp' },
                { name: 'MiniMessage', value: 'minimessage' },
              ]}
            >
              {t('motd.output.format@@Output format')}
            </SelectMenu>
          </Output>
          <p class="text-lum-text-secondary text-xs">
            {store.format === 'properties'
              ? t(
                  'motd.output.help.properties@@Paste this line into your server.properties file (it replaces the existing motd= line).'
                )
              : store.format === 'section'
                ? t(
                    'motd.output.help.section@@Section-sign format, accepted by most plugin configs that support legacy colors.'
                  )
                : store.format === 'minimessage'
                  ? t(
                      'motd.output.help.minimessage@@MiniMessage format for Paper, Velocity, MiniMOTD, and modern Adventure-based plugins.'
                    )
                  : t(
                      'motd.output.help.amp@@Ampersand format, for plugins that translate & color codes.'
                    )}
          </p>

          <div class="lum-card lum-bg-lum-card-bg/40 flex flex-col gap-3">
            <span class="text-lum-text-secondary text-sm">
              {t(
                'motd.previewSettings@@Preview settings (not part of the MOTD)'
              )}
            </span>
            <Label
              for="label"
              label={t('motd.previewSettings.label@@Server label')}
              class="text-lum-text-secondary text-sm"
            >
              <input
                id="label"
                class="lum-input w-full"
                value={store.label}
                onInput$={(e, el) => {
                  store.label = el.value;
                }}
              />
            </Label>
            <div class="flex gap-2">
              <Label
                for="online"
                label={t('motd.previewSettings.online@@Players online')}
                class="text-lum-text-secondary text-sm"
              >
                <NumberInput
                  input
                  id="online"
                  min={0}
                  class="w-full"
                  value={store.playersOnline}
                  onInput$={(e, el) => {
                    store.playersOnline = Math.max(0, Number(el.value) || 0);
                  }}
                />
              </Label>
              <Label
                for="max"
                label={t('motd.previewSettings.max@@Max players')}
                class="text-lum-text-secondary text-sm"
              >
                <NumberInput
                  input
                  id="max"
                  min={0}
                  class="w-full"
                  value={store.playersMax}
                  onInput$={(e, el) => {
                    store.playersMax = Math.max(0, Number(el.value) || 0);
                  }}
                />
              </Label>
            </div>
          </div>
        </div>
      </div>
      <div class="h-12" />
    </section>
  );
});

export const head = generateHead({
  title: 'Minecraft MOTD Designer & server.properties Generator - Birdflop',
  description:
    'Design your Minecraft server MOTD with colors, gradients, formatting and a favicon, then copy it into server.properties. Developed by Birdflop. ' +
    defaultDescription,
});
