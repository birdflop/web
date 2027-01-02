import { component$ } from '@qwik.dev/core';

/** A tile with the plugin's initial, in a color that follows from its slug. */
export default component$<{ name: string; slug: string; size: number }>(
  ({ name, slug, size }) => {
    const hue = Array.from(slug).reduce(
      (h, c) => (h * 31 + c.charCodeAt(0)) % 360,
      210
    );
    return (
      <div
        aria-hidden="true"
        class="rounded-lum-1 flex shrink-0 items-center justify-center font-extrabold text-white uppercase"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          fontSize: `${Math.round(size * 0.5)}px`,
          background: `linear-gradient(145deg, oklch(0.62 0.13 ${hue}), oklch(0.38 0.1 ${hue + 25}))`,
        }}
      >
        {Array.from(name)[0]}
      </div>
    );
  }
);
