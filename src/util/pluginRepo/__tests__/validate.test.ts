import { describe, expect, it } from 'vite-plus/test';
import { isZip, jarKey } from '../storage';
import { checkDetails, checkVersion, jarName, webLink } from '../validate';

const version = {
  number: '1.0.0',
  channel: 'release',
  platforms: ['paper'],
  gameVersions: ['26.4'],
};

describe('plugin validation', () => {
  it('only accepts web links', () => {
    expect(webLink('https://example.com/a')).toBe('https://example.com/a');
    for (const link of ['javascript:alert(1)', '/plugins', 'example.com', 5])
      expect(webLink(link)).toBeNull();
  });

  it('makes file names safe for a header', () => {
    expect(jarName('My Plugin-1.0.jar')).toBe('My-Plugin-1.0.jar');
    expect(jarName('a"\r\nSet-Cookie: x.jar')).toBe('a-Set-Cookie-x.jar');
    expect(jarName('../../etc/passwd')).toBe('etc-passwd.jar');
    expect(jarName(undefined)).toBe('plugin.jar');
  });

  it('only builds storage keys from file IDs', () => {
    const id = '3b241101-e2bb-4255-8caf-4136c566a962';
    expect(jarKey(id)).toBe(`plugins/${id}.jar`);
    for (const bad of ['', '../x', `${id}/..`, null])
      expect(jarKey(bad)).toBeNull();
  });

  it('recognizes jars by their bytes', () => {
    expect(isZip(new Uint8Array([0x50, 0x4b, 3, 4, 9]))).toBe(true);
    expect(isZip(new TextEncoder().encode('<html>'))).toBe(false);
    expect(isZip(new Uint8Array())).toBe(false);
  });

  it('drops values it does not know', () => {
    expect(
      checkVersion({
        ...version,
        platforms: ['paper', 'nukkit'],
        requires: ['Vault', '<b>', 7],
      })
    ).toMatchObject({ value: { platforms: ['paper'], requires: ['Vault'] } });
  });

  it('refuses input of the wrong shape', () => {
    for (const input of [
      null,
      undefined,
      'x',
      [],
      { ...version, number: 'a/b' },
    ])
      expect(checkVersion(input)).toHaveProperty('error');
    for (const input of [null, 'x', {}, { name: 'x'.repeat(500) }])
      expect(checkDetails(input)).toHaveProperty('error');
  });
});
