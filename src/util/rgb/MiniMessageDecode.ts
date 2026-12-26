import { hexToRGB, rgbToHex } from '@birdflop/rgbirdflop';

export interface MiniMessageNode {
  type: 'root' | 'tag' | 'text';
  id: number;
  value?: string;
  tagName?: string;
  params?: string[];
  children: MiniMessageNode[];
}

const MINIMESSAGE_COLOR_MAP: Record<string, string> = {
  black: '#000000',
  dark_blue: '#0000aa',
  darkblue: '#0000aa',
  dark_green: '#00aa00',
  darkgreen: '#00aa00',
  dark_aqua: '#00aaaa',
  darkaqua: '#00aaaa',
  dark_red: '#aa0000',
  darkred: '#aa0000',
  dark_purple: '#aa00aa',
  darkpurple: '#aa00aa',
  gold: '#ffaa00',
  gray: '#aaaaaa',
  dark_gray: '#555555',
  darkgray: '#555555',
  blue: '#5555ff',
  green: '#55ff55',
  aqua: '#55ffff',
  red: '#ff5555',
  light_purple: '#ff55ff',
  lightpurple: '#ff55ff',
  yellow: '#ffff55',
  white: '#ffffff',
};

const SUPPORTED_TAG_NAMES = new Set([
  'color',
  'colour',
  'c',
  'gradient',
  'g',
  'bold',
  'b',
  'italic',
  'em',
  'i',
  'underlined',
  'underline',
  'u',
  'strikethrough',
  'st',
  'obfuscated',
  'obf',
]);

const HEX_COLOR_RE = /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

function isColor(str: string): boolean {
  const clean = str.toLowerCase();
  if (MINIMESSAGE_COLOR_MAP[clean] !== undefined) {
    return true;
  }
  return HEX_COLOR_RE.test(str);
}

function resolveColor(str: string): string | null {
  const clean = str.toLowerCase();
  if (MINIMESSAGE_COLOR_MAP[clean] !== undefined) {
    return MINIMESSAGE_COLOR_MAP[clean];
  }
  const hexMatch = HEX_COLOR_RE.exec(str);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
    }
    return `#${hex.toLowerCase()}`;
  }
  return null;
}

function tokenize(input: string) {
  const tokens: Array<{ type: 'tag' | 'text'; value: string }> = [];
  let i = 0;
  while (i < input.length) {
    if (input[i] === '<') {
      if (i > 0 && input[i - 1] === '\\') {
        // escaped `<`
      } else {
        let j = i + 1;
        let escaped = false;
        while (j < input.length) {
          if (input[j] === '\\') {
            escaped = !escaped;
          } else if (input[j] === '>') {
            if (!escaped) {
              break;
            }
            escaped = false;
          } else {
            escaped = false;
          }
          j++;
        }
        if (j < input.length) {
          const tagContent = input.substring(i + 1, j);
          tokens.push({ type: 'tag', value: tagContent });
          i = j + 1;
          continue;
        }
      }
    }

    const start = i;
    while (i < input.length) {
      if (input[i] === '<') {
        if (i > 0 && input[i - 1] === '\\') {
          i++;
          continue;
        }
        break;
      }
      i++;
    }
    let textVal = input.substring(start, i);
    textVal = textVal.replace(/\\</g, '<').replace(/\\>/g, '>');
    tokens.push({ type: 'text', value: textVal });
  }
  return tokens;
}

function parseMiniMessage(
  tokens: Array<{ type: 'tag' | 'text'; value: string }>
): MiniMessageNode {
  let nextNodeId = 0;
  const root: MiniMessageNode = {
    type: 'root',
    id: nextNodeId++,
    children: [],
  };
  const stack: MiniMessageNode[] = [root];

  for (const token of tokens) {
    if (token.type === 'text') {
      const textNode: MiniMessageNode = {
        type: 'text',
        id: nextNodeId++,
        value: token.value,
        children: [],
      };
      stack[stack.length - 1].children.push(textNode);
    } else if (token.type === 'tag') {
      const content = token.value.trim();
      const isClosing = content.startsWith('/') || content.startsWith('!');
      if (isClosing) {
        const tagName = content.slice(1).toLowerCase();
        let foundIndex = -1;
        if (tagName === '') {
          if (stack.length > 1) {
            foundIndex = stack.length - 1;
          }
        } else {
          for (let i = stack.length - 1; i >= 1; i--) {
            const currentTag = stack[i].tagName || '';
            const match =
              currentTag === tagName ||
              ((tagName === 'color' ||
                tagName === 'colour' ||
                tagName === 'c' ||
                isColor(tagName)) &&
                (currentTag === 'color' ||
                  currentTag === 'colour' ||
                  currentTag === 'c')) ||
              ((tagName === 'gradient' || tagName === 'g') &&
                (currentTag === 'gradient' || currentTag === 'g'));
            if (match) {
              foundIndex = i;
              break;
            }
          }
        }
        if (foundIndex !== -1) {
          stack.splice(foundIndex);
        }
      } else {
        const parts = content.split(':').map((p) => p.trim());
        const rawTagName = parts[0].toLowerCase();
        let tagName = rawTagName;
        let params = parts.slice(1);

        if (isColor(rawTagName)) {
          tagName = 'color';
          params = [rawTagName];
        }

        const node: MiniMessageNode = {
          type: 'tag',
          id: nextNodeId++,
          tagName,
          params,
          children: [],
        };

        stack[stack.length - 1].children.push(node);
        stack.push(node);
      }
    }
  }
  return root;
}

type CharFormatting = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  obfuscate?: boolean;
};

type ResolvedSpanColor =
  | { kind: 'solid'; hex: string }
  | {
      kind: 'gradient';
      stops: [number, number, number][];
      start: number;
      end: number;
    };

function resolveSpanFormatting(activeTags: MiniMessageNode[]): CharFormatting {
  const activeFmts: CharFormatting = {};
  for (const tag of activeTags) {
    const name = tag.tagName;
    if (name === 'bold' || name === 'b') activeFmts.bold = true;
    else if (name === 'italic' || name === 'em' || name === 'i')
      activeFmts.italic = true;
    else if (name === 'underlined' || name === 'underline' || name === 'u')
      activeFmts.underline = true;
    else if (name === 'strikethrough' || name === 'st')
      activeFmts.strikethrough = true;
    else if (name === 'obfuscated' || name === 'obf')
      activeFmts.obfuscate = true;
  }
  return activeFmts;
}

export function decodeMiniMessage(input: string) {
  const tokens = tokenize(input);

  const hasColorTags = tokens.some((t) => {
    if (t.type !== 'tag') return false;
    const content = t.value.trim();
    if (content.startsWith('/') || content.startsWith('!')) return true;
    const colonIdx = content.indexOf(':');
    const rawTagName = (colonIdx === -1 ? content : content.slice(0, colonIdx))
      .trim()
      .toLowerCase();
    return isColor(rawTagName) || SUPPORTED_TAG_NAMES.has(rawTagName);
  });

  if (!hasColorTags) {
    return null;
  }

  const root = parseMiniMessage(tokens);

  const spans: Array<{ text: string; activeTags: MiniMessageNode[] }> = [];
  function dfs(node: MiniMessageNode, activeTags: MiniMessageNode[]) {
    if (node.type === 'text' && node.value) {
      spans.push({ text: node.value, activeTags });
    } else if (node.type === 'tag' || node.type === 'root') {
      const nextActive =
        node.type === 'tag' ? [...activeTags, node] : activeTags;
      for (const child of node.children) {
        dfs(child, nextActive);
      }
    }
  }
  dfs(root, []);

  let currentIndex = 0;
  const spansWithIndices = spans.map((span) => {
    const start = currentIndex;
    const end = currentIndex + span.text.length;
    currentIndex = end;
    return { ...span, start, end };
  });

  const totalLength = currentIndex;
  const plainText = spans.map((s) => s.text).join('');

  const tagRanges = new Map<number, { start: number; end: number }>();
  for (const span of spansWithIndices) {
    for (const tag of span.activeTags) {
      const existing = tagRanges.get(tag.id);
      if (!existing) {
        tagRanges.set(tag.id, { start: span.start, end: span.end });
      } else {
        existing.end = span.end;
      }
    }
  }

  // Cache parsed gradient stops per tag id so nested spans reuse them.
  const gradientStopsCache = new Map<number, [number, number, number][]>();

  const resolveSpanColor = (
    activeTags: MiniMessageNode[]
  ): ResolvedSpanColor => {
    for (let tIdx = activeTags.length - 1; tIdx >= 0; tIdx--) {
      const tag = activeTags[tIdx];
      if (
        tag.tagName === 'color' ||
        tag.tagName === 'colour' ||
        tag.tagName === 'c'
      ) {
        const hex =
          tag.params && tag.params[0] ? resolveColor(tag.params[0]) : null;
        if (hex) {
          return { kind: 'solid', hex };
        }
      } else if (tag.tagName === 'gradient' || tag.tagName === 'g') {
        let stops = gradientStopsCache.get(tag.id);
        if (!stops) {
          const gColors = tag.params
            ? tag.params
                .map((p) => resolveColor(p))
                .filter((c): c is string => c !== null)
            : [];
          stops = gColors.map((hex) => {
            const rgb = hexToRGB(hex);
            return [rgb[0], rgb[1], rgb[2]];
          });
          gradientStopsCache.set(tag.id, stops);
        }
        if (stops.length === 1) {
          return {
            kind: 'solid',
            hex: `#${rgbToHex(stops[0]).toLowerCase()}`,
          };
        }
        if (stops.length > 1) {
          const range = tagRanges.get(tag.id);
          if (range) {
            return {
              kind: 'gradient',
              stops,
              start: range.start,
              end: range.end,
            };
          }
          return { kind: 'solid', hex: '#ffffff' };
        }
      }
    }
    return { kind: 'solid', hex: '#ffffff' };
  };

  const charColors: Array<{ hex: string; pos: number }> = [];
  const charFormattings: CharFormatting[] = [];
  const posScale = totalLength > 1 ? 100 / (totalLength - 1) : 0;

  for (const span of spansWithIndices) {
    const colorSource = resolveSpanColor(span.activeTags);
    const activeFmts = resolveSpanFormatting(span.activeTags);

    if (colorSource.kind === 'solid') {
      for (let i = span.start; i < span.end; i++) {
        charColors.push({
          hex: colorSource.hex,
          pos: posScale * i,
        });
        charFormattings.push({ ...activeFmts });
      }
    } else {
      const { stops, start: gStart, end: gEnd } = colorSource;
      const denom = gEnd - gStart - 1;
      const maxStopIndex = stops.length - 1;
      for (let i = span.start; i < span.end; i++) {
        const t = denom > 0 ? (i - gStart) / denom : 0;
        const idx = t * maxStopIndex;
        const low = Math.floor(idx);
        const high = Math.ceil(idx);
        const ratio = idx - low;
        const c1 = stops[low];
        const c2 = stops[high];
        const hex = `#${rgbToHex([
          c1[0] + (c2[0] - c1[0]) * ratio,
          c1[1] + (c2[1] - c1[1]) * ratio,
          c1[2] + (c2[2] - c1[2]) * ratio,
        ]).toLowerCase()}`;
        charColors.push({
          hex,
          pos: posScale * i,
        });
        charFormattings.push({ ...activeFmts });
      }
    }
  }

  return { plainText, charColors, charFormattings };
}
