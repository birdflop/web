import { component$, type ClassList } from '@qwik.dev/core';

const fallbackAvatar = '/branding/icon.png';

/**
 * A user's profile picture. It's an <object> rather than an <img> so that
 * when the URL no longer works (e.g. a Discord avatar changed after the user
 * signed in) the browser shows the Birdflop icon inside it instead of a
 * broken image with its alt text, without needing any JS.
 */
export default component$<{
  src: string;
  alt: string;
  /** Rendered width and height in px. */
  size: number;
  class?: ClassList;
}>(({ src, alt, size, class: className }) => (
  <object
    data={src}
    width={size}
    height={size}
    aria-label={alt}
    class={['shrink-0 overflow-hidden rounded-full!', className]}
  >
    <img
      src={fallbackAvatar}
      alt={alt}
      width={size}
      height={size}
      class="h-full w-full"
    />
  </object>
));
