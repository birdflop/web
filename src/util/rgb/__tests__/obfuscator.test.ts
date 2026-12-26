import { describe, expect, it } from 'vite-plus/test';
import { getObfuscatedChar, obfuscateText } from '../obfuscator';

describe('obfuscator', () => {
  it('preserves spaces and keeps characters within their Minecraft glyph width pool', () => {
    expect(getObfuscatedChar(' ')).toBe(' ');

    const width2 = new Set(['!', ',', '.', ':', ';', 'i', '|']);
    const width3 = new Set(["'", '`', 'l']);
    const width4 = new Set(['I', '[', ']', 't']);
    const width5 = new Set(['"', '(', ')', '*', '<', '>', 'f', 'k', '{', '}']);

    for (let i = 0; i < 20; i++) {
      expect(width2.has(getObfuscatedChar('i'))).toBe(true);
      expect(width3.has(getObfuscatedChar('l'))).toBe(true);
      expect(width4.has(getObfuscatedChar('t'))).toBe(true);
      expect(width5.has(getObfuscatedChar('f'))).toBe(true);
      expect(getObfuscatedChar('@')).toBe('@');
    }
  });

  it('obfuscates strings code-point by code-point while preserving spaces and length', () => {
    const out = obfuscateText('Hi 🐦!');
    expect(Array.from(out)).toHaveLength(5);
    expect(out[2]).toBe(' ');
  });
});
