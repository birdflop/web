import { component$, useSignal } from '@qwik.dev/core';
import { createDOM } from '@qwik.dev/core/testing';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import {
  ANIMATION_STYLES,
  animTABDefaults,
  rgbDefaults,
} from '@birdflop/rgbirdflop';
import AnimTabPreview from './AnimTabPreview';

// The Qwik test renderer optionally formats DOM assertions with Prettier.
vi.mock('__vite-optional-peer-dep:prettier:@qwik.dev/core', () => ({
  format: (value: string) => value,
}));
vi.mock('../Input', async () => {
  const { createContextId } = await import('@qwik.dev/core');
  return { selectionContext: createContextId('selection') };
});
vi.mock('../RGBirdflop', async () => {
  const { createContextId } = await import('@qwik.dev/core');
  return { rgbStoreContext: createContextId('rgb') };
});
vi.mock('~/routes/resources/animtab', async () => {
  const { createContextId } = await import('@qwik.dev/core');
  return { animtabStoreContext: createContextId('animtab') };
});

let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
});

async function preview(
  text: string,
  colors: (string | null)[],
  type = animTABDefaults.type,
  colorLength = 1
) {
  const { render, screen } = await createDOM();
  const result = await render(
    <AnimTabPreview
      rgbStore={{ ...rgbDefaults, text, colorLength }}
      animtabStore={{ ...animTABDefaults, type }}
      currentFrameIndex={0}
      framesList={[colors]}
    />
  );
  cleanup = () => result.cleanup();
  return Array.from(screen.querySelectorAll('.char-span'));
}

it('applies the single cycle color and shadow to every character', async () => {
  const chars = await preview(
    'Bird',
    ['123456'],
    ANIMATION_STYLES.FULL_TEXT_CYCLE
  );
  expect(chars).toHaveLength(4);
  const styles = chars.map((char) => char.getAttribute('style'));
  expect(styles[0]).toContain('text-shadow');
  expect(new Set(styles).size).toBe(1);
});

it('keeps emoji intact and uses textarea offsets for following characters', async () => {
  const chars = await preview('A🐦B', ['FF0000', '00FF00', '0000FF']);
  expect(chars.map((char) => char.textContent)).toEqual(['A', '🐦', 'B']);
  expect(chars.map((char) => char.getAttribute('data-index'))).toEqual([
    '0',
    '1',
    '3',
  ]);
});

it('matches the exported color groups across emoji and newlines', async () => {
  const chars = await preview(
    '🐦a\nb',
    ['FF0000', '00FF00'],
    ANIMATION_STYLES.LEFT_TO_RIGHT,
    2
  );
  expect(chars.map((char) => char.getAttribute('data-text'))).toEqual([
    '🐦',
    'a',
    '\n',
    'b',
  ]);
  const styles = chars.map((char) => char.getAttribute('style'));
  expect(styles[0]).toEqual(styles[1]);
  expect(styles[2]).toEqual(styles[3]);
  expect(styles[1]).not.toEqual(styles[2]);
});

const NextFrame = component$(() => {
  const next = useSignal(false);
  return (
    <button onClick$={() => (next.value = true)}>
      <AnimTabPreview
        rgbStore={{ ...rgbDefaults, text: next.value ? '🐦B' : 'AB' }}
        animtabStore={animTABDefaults}
        currentFrameIndex={next.value ? 1 : 0}
        framesList={[
          ['FF0000', '00FF00'],
          ['0000FF', 'FFFF00'],
        ]}
      />
    </button>
  );
});

it('updates the characters already on the page', async () => {
  const { render, screen, userEvent } = await createDOM();
  const result = await render(<NextFrame />);
  cleanup = () => result.cleanup();
  const first = () => {
    const char = screen.querySelector('.char-span');
    return ['style', 'data-end'].map((name) => char?.getAttribute(name));
  };
  expect(first()).toEqual([expect.stringContaining('#FF0000'), '1']);
  await userEvent('button', 'click');
  expect(first()).toEqual([expect.stringContaining('#0000FF'), '2']);
});
