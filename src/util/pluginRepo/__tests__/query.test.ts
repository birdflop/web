import { describe, expect, it } from 'vite-plus/test';
import {
  downloadGameVersions,
  expectedRange,
  forwardCompatibleBuilds,
  parsePluginQuery,
  pickVersion,
  queryPlugins,
} from '../query';
import { GAME_VERSIONS, type PluginVersion, type RepoPlugin } from '../types';

const build = (number: string, rest: Partial<PluginVersion> = {}) =>
  ({
    number,
    channel: 'release',
    gameVersions: ['1.21.11', '1.21.10'],
    platforms: ['paper'],
    forwardCompatible: false,
    downloads: 0,
    ...rest,
  }) as PluginVersion;

const plugin = (...versions: PluginVersion[]) =>
  ({
    name: 'Test',
    summary: '',
    author: '',
    categories: [],
    license: 'MIT',
    downloads: 0,
    versions,
  }) as unknown as RepoPlugin;

const found = (p: RepoPlugin, query: string) =>
  queryPlugins([p], parsePluginQuery(new URLSearchParams(query))).total === 1;

describe('forward compatible plugins', () => {
  it('match newer game versions, but not older or skipped ones', () => {
    const p = plugin(
      build('1', {
        gameVersions: ['1.21.11', '1.21.9'],
        forwardCompatible: true,
      })
    );
    expect(found(p, 'version=26.4.1')).toBe(true);
    expect(found(p, 'version=1.21.11')).toBe(true);
    expect(found(p, 'version=1.21.10')).toBe(false);
    expect(found(p, 'version=1.20')).toBe(false);
    expect(found(p, 'version=26.4.1&platform=velocity')).toBe(false);
    expect(found(plugin(build('1')), 'version=26.4.1')).toBe(false);
  });

  it('only count the newest build', () => {
    const p = plugin(build('2'), build('1', { forwardCompatible: true }));
    expect(found(p, 'version=26.4.1')).toBe(false);
    expect(forwardCompatibleBuilds(p)).toEqual([]);
    expect(downloadGameVersions(p)).toEqual(['1.21.11', '1.21.10']);
  });

  it('keep counting when a beta or another platform is newer', () => {
    const stable = build('1', { forwardCompatible: true });
    for (const newer of [
      build('2', { channel: 'beta' }),
      build('2', { platforms: ['velocity'] }),
    ])
      expect(pickVersion(plugin(newer, stable), 'paper', '26.4.1')).toBe(
        stable
      );
  });

  it('show the range up to the newest release', () => {
    const range = (...gameVersions: PluginVersion['gameVersions']) =>
      expectedRange([build('1', { gameVersions, forwardCompatible: true })]);
    const newest = GAME_VERSIONS[0];
    expect(range('1.17.1', '1.16.5')).toBe(`1.17.1 - ${newest}`);
    expect(range(newest, '1.21')).toBe('');
    expect(expectedRange([build('1')])).toBe('');
  });

  it('prefer a build made for the version', () => {
    const made = build('1', { gameVersions: ['26.1'] });
    const expected = build('2', { forwardCompatible: true });
    expect(pickVersion(plugin(expected, made), 'paper', '26.1')).toBe(made);
    expect(pickVersion(plugin(expected, made), 'paper', '26.2')).toBe(expected);
  });
});
