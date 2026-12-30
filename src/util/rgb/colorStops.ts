import { type ColorStop, sortColors } from '@birdflop/rgbirdflop';

// Never mutate the original stop. Other views may still render that object,
// and sorting can move the edited stop out from under an open picker.
export function editColorStop(
  colors: readonly ColorStop[],
  index: number,
  patch: { hex: string } | { pos: number }
) {
  const current = colors[index];
  if (!current) return;
  const edited = { ...current };
  if ('hex' in patch) {
    edited.hex = patch.hex;
  } else {
    if (!Number.isFinite(patch.pos)) return;
    edited.pos =
      Math.round(Math.min(100, Math.max(0, patch.pos)) * 1000) / 1000;
  }

  const next = colors.slice();
  next[index] = edited;
  const sorted = sortColors(next);
  // Identical colors and equal positions are both valid.
  return { colors: sorted, index: sorted.indexOf(edited) };
}

export function removeColorStop(colors: readonly ColorStop[], index: number) {
  if (colors.length < 2 || !colors[index]) return;
  return colors.filter((_, i) => i !== index);
}
