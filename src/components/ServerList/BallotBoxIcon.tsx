import { component$ } from '@qwik.dev/core';
import { BaseIcon, type IconProps } from 'lucide-icons-qwik/base-icon';

// A ballot dropping into a box, drawn on the Lucide grid. Lucide's own Vote
// icon has no box.
export default component$<IconProps>((props) => (
  <BaseIcon name="ballot-box" {...props}>
    <path d="M7 13V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v9" />
    <path d="m9.5 7.5 2 2 3.5-3.5" />
    <path d="M2 13h20" />
    <path d="M4 13v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
  </BaseIcon>
));
