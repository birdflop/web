import { describe, expect, it } from 'vite-plus/test';
import type { Cookie } from '@qwik.dev/router';
import { getCookies } from '~/util/dataUtils';
import { environmentOptions, softwareOptionsFlags } from '..';
import {
  availableFlags,
  selectFlagOption,
  restoreFlagSettings,
  supportsToggle,
} from '../settings';
import { serverType } from '../environment/serverType';
import { flagsDefaults, generateResult } from '../generateResult';

describe('flags generator options', () => {
  it('offers every default flag set in the selector', () => {
    for (const key of Object.keys(softwareOptionsFlags)) {
      const { serverType: server } = restoreFlagSettings({ serverType: key });
      expect(server).toBe(key);
      const values = availableFlags(server).map((o) => o.value);
      expect(values).toContain(serverType[key].default.flags);
      expect(new Set(values)).toEqual(new Set(serverType[key].flags));
    }
  });

  it('has a generator for each displayed flag set and environment', () => {
    for (const server of Object.keys(softwareOptionsFlags)) {
      const profile = serverType[server];
      for (const flags of profile.flags) {
        for (const os of Object.keys(environmentOptions)) {
          const settings = restoreFlagSettings({
            serverType: server,
            operatingSystem: os,
            flags,
          });
          expect(settings).toMatchObject({
            serverType: server,
            operatingSystem: os,
            flags,
          });
          expect(generateResult(settings).script).toContain('-jar server.jar');
        }
      }
    }
  });
});

describe('restoring flags settings', () => {
  it('keeps supported fields without nesting stale cookie metadata', () => {
    const requested = {
      serverType: 'purpur',
      operatingSystem: 'windows',
      flags: 'meowice',
      memory: 13.5,
      fileName: 'purpur-1.21.1.jar',
      extraFlags: ['meowiceGraalVM', 'vectors'],
      variables: true,
      calcOverhead: false,
      autoRestart: true,
      gui: true,
    };
    const restored = restoreFlagSettings({
      ...requested,
      cookies: { cookies: {} },
      errors: [],
      withResult: false,
      withFlags: true,
    });
    expect(restored).toEqual({ ...flagsDefaults, ...requested });
    expect(restoreFlagSettings(restored)).toEqual(restored);
  });

  it('restores a saved configuration with URL overrides', () => {
    const cookie = {
      get: () => ({
        value: JSON.stringify({
          serverType: 'waterfall',
          operatingSystem: 'windows',
          memory: 8,
        }),
      }),
    } as unknown as Cookie;
    const { cookies } = getCookies(
      cookie,
      'parsed',
      new URLSearchParams('memory=12.5&calcOverhead=false')
    );
    const restored = restoreFlagSettings(cookies);
    expect(restored).toMatchObject({
      serverType: 'waterfall',
      operatingSystem: 'windows',
      flags: 'proxy',
      memory: 12.5,
      calcOverhead: false,
    });
    expect(generateResult(restored).script).toContain('-Xmx12800M');
  });

  it('uses defaults for invalid keys and script settings', () => {
    for (const key of [
      'forge',
      'spigot',
      'fabric',
      'constructor',
      '__proto__',
      'toString',
      null,
    ]) {
      const restored = restoreFlagSettings({
        serverType: key,
        operatingSystem: key,
        flags: key,
        extraFlags: [key],
        fileName: 'server.jar\nother',
        memory: 2.7,
        calcOverhead: 'false',
        gui: {},
        variables: 'yes',
      });
      expect(restored).toEqual(flagsDefaults);
      expect(generateResult(restored).script).toContain('-jar server.jar');
    }
  });

  it('clears incompatible flags and switches when changing platforms', () => {
    const proxy = restoreFlagSettings({
      serverType: 'purpur',
      gui: true,
      extraFlags: ['vectors'],
      variables: true,
      autoRestart: true,
    });
    selectFlagOption(proxy, 'serverType', 'velocity');
    selectFlagOption(proxy, 'operatingSystem', 'command');
    expect(proxy).toMatchObject({
      flags: 'proxy',
      gui: false,
      extraFlags: [],
      variables: false,
      autoRestart: false,
    });
    expect(availableFlags('velocity').map((o) => o.value)).toEqual([
      'none',
      'proxy',
    ]);
    selectFlagOption(proxy, 'serverType', 'paper');
    expect(proxy.flags).toBe('aikars');
    expect(supportsToggle(proxy, 'gui')).toBe(true);
    selectFlagOption(proxy, 'flags', 'none');
    expect(proxy.flags).toBe('none');
  });

  it('selects only compatible extra flags once and never shares the defaults array', () => {
    const settings = restoreFlagSettings({
      serverType: 'purpur',
      extraFlags: ['vectors', 'vectors', 'meowiceGraalVM', 'missing'],
    });
    expect(settings.extraFlags).toEqual(['vectors']);
    settings.extraFlags.length = 0;
    expect(restoreFlagSettings({ serverType: 'purpur' }).extraFlags).toEqual([
      'vectors',
    ]);
    expect(restoreFlagSettings({}).extraFlags).not.toBe(
      flagsDefaults.extraFlags
    );
  });
});
