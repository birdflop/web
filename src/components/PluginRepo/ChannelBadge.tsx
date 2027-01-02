import { component$ } from '@qwik.dev/core';
import type { Channel } from '~/util/pluginRepo/types';

const STYLES: Record<Channel, string> = {
  release: 'lum-bg-green/60',
  beta: 'lum-bg-orange/60',
  alpha: 'lum-bg-red/60',
};

export default component$<{ channel: Channel }>(({ channel }) => (
  <span
    class={[
      'rounded-lum-2 px-2 py-0.5 text-xs font-semibold capitalize',
      STYLES[channel],
    ]}
  >
    {channel}
  </span>
));
