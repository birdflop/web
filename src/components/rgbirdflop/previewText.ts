import { colorGroupSize, segmentText } from '@birdflop/rgbirdflop';

export function maxColorLength(text: string, colorCount: number) {
  return Math.max(
    1,
    Math.floor(segmentText(text).length / Math.max(1, colorCount))
  );
}

export function isLineBreak(text: string) {
  return text === '\n' || text === '\r' || text === '\r\n';
}

/** Colors step by grapheme. Textarea selections use UTF-16 offsets. */
export function previewCharacters(text: string, colorLength = 1, offset = 0) {
  const size = colorGroupSize(colorLength);
  const characters = segmentText(text).map((char, index) => {
    const start = offset;
    offset += char.length;
    return { char, start, end: offset, bucket: Math.floor(index / size) };
  });
  return { characters, bucketCount: Math.ceil(characters.length / size) };
}

export type PreviewCharacter = ReturnType<
  typeof previewCharacters
>['characters'][number];

type HitTarget = {
  start: number;
  end: number;
  newline: boolean;
  rect: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>;
};

/** Pick a textarea boundary even when a span represents several code units. */
export function caretOffsetAtPoint(targets: HitTarget[], x: number, y: number) {
  if (!targets.length) return 0;
  let top = Infinity;
  let bottom = -Infinity;
  let closest = Infinity;
  const distances = targets.map(({ rect }) => {
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
    const distance = Math.max(0, rect.top - y, y - rect.bottom);
    closest = Math.min(closest, distance);
    return distance;
  });
  if (y < top - 10) return 0;
  if (y > bottom + 10) return targets[targets.length - 1].end;

  const line = targets
    .filter((_, i) => distances[i] <= closest + 5)
    .sort((a, b) => a.rect.left - b.rect.left);
  for (const { start, newline, rect } of line) {
    if (x < (newline ? rect.right : (rect.left + rect.right) / 2)) return start;
  }
  const last = line[line.length - 1];
  return last.newline ? last.start : last.end;
}
