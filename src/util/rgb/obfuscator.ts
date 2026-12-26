const WIDTH_POOLS: Record<number, string[]> = {
  2: ['!', ',', '.', ':', ';', 'i', '|'],
  3: ["'", '`', 'l'],
  4: ['I', '[', ']', 't'],
  5: ['"', '(', ')', '*', '<', '>', 'f', 'k', '{', '}'],
  6: [
    '0',
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    'A',
    'B',
    'C',
    'D',
    'E',
    'F',
    'G',
    'H',
    'J',
    'K',
    'L',
    'M',
    'N',
    'O',
    'P',
    'Q',
    'R',
    'S',
    'T',
    'U',
    'V',
    'W',
    'X',
    'Y',
    'Z',
    'a',
    'b',
    'c',
    'd',
    'e',
    'g',
    'h',
    'j',
    'm',
    'n',
    'o',
    'p',
    'q',
    'r',
    's',
    'u',
    'v',
    'w',
    'x',
    'y',
    'z',
    '#',
    '$',
    '%',
    '&',
    '+',
    '-',
    '=',
    '?',
    '_',
    '~',
    '^',
    '\\',
    '/',
  ],
  7: ['@'],
};

const DEFAULT_POOL = WIDTH_POOLS[6];

const CHAR_TO_POOL = new Map<string, string[]>();
for (const pool of Object.values(WIDTH_POOLS)) {
  for (const ch of pool) {
    CHAR_TO_POOL.set(ch, pool);
  }
}

export function getObfuscatedChar(char: string): string {
  if (char === ' ') return ' ';

  const pool = CHAR_TO_POOL.get(char) ?? DEFAULT_POOL;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function obfuscateText(text: string): string {
  let result = '';
  for (const char of text) {
    result += getObfuscatedChar(char);
  }
  return result;
}
