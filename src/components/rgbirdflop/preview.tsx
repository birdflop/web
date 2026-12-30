import {
  applyFont,
  FORMAT_KEYS,
  rgbDefaults,
  type Formatting,
} from '@birdflop/rgbirdflop';
import { getClassObject } from '@luminescent/ui-qwik';
import { ClassList, component$, type JSXOutput } from '@qwik.dev/core';
import type { Selection } from './Input';
import { isLineBreak, type PreviewCharacter } from './previewText';

export function toCSS(rgb?: number[]): string {
  return `rgba(${rgb?.slice(0, 3).join(',') || '0,0,0'}, ${rgb?.[3] !== undefined ? rgb[3] / 255 : 1})`;
}

export function getFormattingSignature(formatting: Formatting) {
  return (
    FORMAT_KEYS.map((key) => (formatting[key] ? '1' : '0')).join('') +
    ':' +
    (formatting.font || '')
  );
}

export function getEffectiveFormatting(
  rgbStore: typeof rgbDefaults,
  index: number
) {
  const formatting: Formatting = { ...rgbStore.baseFormatting };

  for (const segment of rgbStore.formatting) {
    if (segment.start <= index && index < segment.end) {
      for (const key of FORMAT_KEYS) {
        if (segment[key] !== undefined) {
          formatting[key] = segment[key];
        }
      }
      if (segment.font !== undefined) {
        formatting.font = segment.font;
      }
    }
  }

  return formatting;
}

export function getFormattingClasses(
  formatting?: Formatting,
  Class?: ClassList
) {
  const decorations = {
    underline: !!formatting?.underline,
    strikethrough: !!formatting?.strikethrough,
    'underline-strikethrough':
      !!formatting?.underline && !!formatting?.strikethrough,
    obfuscate: !!formatting?.obfuscate,
  };

  if (Class)
    return {
      ...getClassObject(Class),
      'font-bold': !!formatting?.bold,
      italic: !!formatting?.italic,
      ...decorations,
    };
  return {
    'font-mc': true,
    'font-mc-bold': !!formatting?.bold,
    'font-mc-italic': !!formatting?.italic,
    'font-mc-bold-italic': !!formatting?.bold && !!formatting?.italic,
    ...decorations,
  };
}

interface StyledCharacter extends PreviewCharacter {
  style: { color: string; textShadow?: string };
}

/** Keep selection, line breaks and pointer targets identical across all previews. */
export function renderPreviewText(
  rgbStore: typeof rgbDefaults,
  characters: StyledCharacter[],
  selection?: Selection
) {
  const rendered: JSXOutput[] = [];
  const cursor =
    selection && selection.start === selection.end ? selection.start : -1;
  for (const character of characters) {
    const { char, start, end } = character;
    if (cursor === start) {
      rendered.push(<span key="custom-cursor" class="custom-cursor" />);
    }
    const formatting = getEffectiveFormatting(rgbStore, start);
    const text = applyFont(char, formatting.font);
    const newline = isLineBreak(char);
    const selected =
      selection &&
      selection.start !== selection.end &&
      end > selection.start &&
      start < selection.end;
    rendered.push(
      <span
        key={`char${start}`}
        // Read from the object: Qwik takes the variables of a loop for
        // constants, and wouldn't update these once they are on the page.
        style={character.style}
        class={{
          'char-span': true,
          'inline!': newline,
          'bg-blue/40 text-white!': !!selected,
          ...getFormattingClasses(formatting, rgbStore.colorFormat?.class),
        }}
        data-text={text}
        data-index={character.start}
        data-end={character.end}
      >
        {newline ? (
          <>
            {'\u00A0'}
            <br />
          </>
        ) : text === ' ' ? (
          '\u00A0'
        ) : (
          text
        )}
      </span>
    );
  }
  const last = characters.at(-1);
  if (cursor === last?.end) {
    rendered.push(<span key="custom-cursor" class="custom-cursor" />);
  }
  if (last && isLineBreak(last.char)) {
    rendered.push(
      <span key="trailing-newline-space" class="inline!">
        {'\u00A0'}
      </span>
    );
  }
  return rendered;
}

export const EmptyPreview = component$(() => (
  <span class="text-lum-text-secondary/25" q:slot="input">
    Birdflop
  </span>
));
