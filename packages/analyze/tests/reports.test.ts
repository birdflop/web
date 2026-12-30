import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { analyzeProfile, analyzeTimings, type Field } from '../src/index.js';

const profileId = 'Example123';
const timingsId = '0123456789abcdef'.repeat(2);
const names = (results: Field[]) => results.map((field) => field.name);

function fixture(
  report: unknown,
  versions: unknown = ['1.21.3'],
  status = 200
) {
  const request = vi.fn((url: string) => {
    if (url === 'https://api.purpurmc.org/v2/purpur') {
      if (versions instanceof Error) return Promise.reject(versions);
      return Promise.resolve(Response.json({ versions }));
    }
    if (
      url !== `https://spark.lucko.me/${profileId}?raw=1` &&
      url !== `https://timings.aikar.co/data.php?id=${timingsId}`
    )
      throw new Error('Unexpected request');
    return Promise.resolve(Response.json(report, { status }));
  });
  vi.stubGlobal('fetch', request);
  return request;
}

function profile(metadata = {}) {
  return {
    metadata: {
      platform: { name: 'Paper', minecraftVersion: '1.21.3', brand: 'Paper' },
      sources: {},
      serverConfigurations: {},
      systemStatistics: {
        java: { vmArgs: '-XX:+UseZGC -Xmx12G', version: '21' },
        cpu: { threads: 4 },
      },
      platformStatistics: { playerCount: 12 },
      ...metadata,
    },
  };
}

function timings(metadata = {}) {
  return {
    timingsMaster: {
      version: 'git-Paper-123 (MC: 1.21.3)',
      plugins: {},
      config: {},
      system: {
        flags: '-XX:+UseZGC -Xmx12G',
        jvmversion: '21',
        timingcost: 50,
        cpu: 4,
      },
      ...metadata,
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reports with partial configuration', () => {
  it('does not log exceptions or invent settings for missing paths', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    fixture(
      profile({
        serverConfigurations: {
          'paper/': '{"world-defaults.yml":{"misc":{}}}',
        },
      })
    );
    const spark = await analyzeProfile(profileId);
    fixture(
      timings({
        config: { bukkit: { 'chunk-gc': { 'period-in-ticks': 600 } } },
      })
    );
    const paper = await analyzeTimings(timingsId);
    expect(errors.mock.calls.length).toBe(0);
    expect(names(spark)).not.toContain('❌ misc.redstone-implementation');
    expect(names(paper)).toEqual(['❌ chunk-gc.period-in-ticks']);
  });

  it('isolates a broken embedded file and keeps valid sibling recommendations', async () => {
    fixture(
      profile({
        serverConfigurations: {
          'spigot.yml': '{bad JSON',
          'bukkit.yml': '{"chunk-gc":{"period-in-ticks":700}}',
          'paper/':
            '{"world-defaults.yml":{"chunks":{"max-auto-save-chunks-per-tick":32}}}',
        },
        systemStatistics: { cpu: { threads: 2 } },
        sources: { a: { name: 'ClearLag' }, b: null },
      })
    );
    const results = await analyzeProfile(profileId);
    expect(names(results)).toEqual(
      expect.arrayContaining([
        '❌ Threads',
        '❌ chunk-gc.period-in-ticks',
        '❌ chunks.max-auto-save-chunks-per-tick',
        '❌ ClearLag',
      ])
    );
    expect(results.every((field) => typeof field.value === 'string')).toBe(
      true
    );
  });

  it('uses plugin predicates for a legacy Paper configuration', async () => {
    fixture(
      timings({
        plugins: { one: { name: 'PhantomSMP' }, two: { name: 'ClearLag' } },
        config: {
          paperspigot: {
            'world-settings': {
              default: { 'phantoms-only-attack-insomniacs': true },
            },
          },
        },
      })
    );
    const results = await analyzeTimings(timingsId);
    expect(names(results)).toContain('❌ ClearLag');
    expect(
      results.find((field) => field.name === '❌ PhantomSMP')?.value
    ).toContain('Enable phantoms');
  });

  it('handles absent CPU data, empty intervals and malformed plugin metadata', async () => {
    fixture(
      timings({
        version: 'custom',
        system: null,
        plugins: { one: null, two: { name: 'Sample', authors: ['A'] } },
        data: [{ minuteReports: [] }, null],
        idmap: { handlerMap: { id: null } },
        config: {
          __________WORLDS__________: {
            one: null,
            two: { gamerules: { maxEntityCramming: 30 } },
          },
        },
      })
    );
    const results = await analyzeTimings(timingsId);
    expect(names(results)).toEqual(['❌ maxEntityCramming']);
  });

  it('uses every valid interval, ignoring zero-duration samples', async () => {
    fixture(
      timings({
        system: { flags: '-Daikars.new.flags=true -Xmx8G', jvmversion: '21' },
        data: [
          {
            minuteReports: [
              { ticks: { timedTicks: 0, playerTicks: 0 } },
              { ticks: { timedTicks: 100, playerTicks: 6400 } },
            ],
          },
        ],
      })
    );
    const results = await analyzeTimings(timingsId);
    expect(results.some((item) => item.value.includes('many players'))).toBe(
      true
    );
  });
});

describe('report sources and release comparisons', () => {
  it('returns a source-specific error for failed or invalid downloads', async () => {
    for (const [report, status] of [
      [null, 200],
      [{}, 200],
      [timings(), 404],
      [profile(), 500],
    ] as const) {
      fixture(report, undefined, status);
      const timing = await analyzeTimings(timingsId);
      const spark = await analyzeProfile(profileId);
      expect(names(timing)).toEqual(['❌ Processing Error']);
      expect(names(spark)).toEqual(['❌ Processing Error']);
      expect(timing[0].value).toMatch(/timings/i);
      expect(spark[0].value).toMatch(/spark/i);
    }
  });

  it('does not echo a failed download or send invalid IDs to a report service', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('internal test details'));
    vi.stubGlobal('fetch', fetch);
    for (const invalid of ['', 'wrong/type', 'id?other=ignored', 'wrong id']) {
      expect(names(await analyzeProfile(invalid))).toEqual([
        '❌ Processing Error',
      ]);
      expect(names(await analyzeTimings(invalid))).toEqual([
        '❌ Processing Error',
      ]);
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(await analyzeProfile(profileId))).not.toContain(
      'internal test details'
    );
  });

  it('does not fetch a release list for unsupported platforms or heap reports', async () => {
    const request = fixture(profile({ platform: { name: 'Unrecognized' } }));
    expect(names(await analyzeProfile(profileId))).toEqual([
      '❌ Processing Error',
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    fixture(profile({ serverConfigurations: undefined }));
    expect(names(await analyzeProfile(profileId))).toEqual([
      '❌ Processing Error',
    ]);
  });

  it('does not claim an empty report is healthy', async () => {
    fixture({ timingsMaster: {} });
    expect(names(await analyzeTimings(timingsId))).toEqual([
      '❌ Processing Error',
    ]);
    fixture({ metadata: { serverConfigurations: {} } });
    expect(names(await analyzeProfile(profileId))).toEqual([
      '❌ Processing Error',
    ]);
  });

  it('continues with relevant checks when version information is unavailable', async () => {
    for (const release of [new Error('offline'), [], ['unknown'], null]) {
      fixture(timings({ system: { cpu: '2' } }), release);
      expect(names(await analyzeTimings(timingsId))).toEqual(['❌ Threads']);
      fixture(profile({ systemStatistics: { cpu: { threads: 1 } } }), release);
      expect(names(await analyzeProfile(profileId))).toEqual(['❌ Threads']);
    }
  });

  it('only suggests an update for a strictly older release', async () => {
    for (const [running, latest, outdated] of [
      ['1.21.9', '1.21.10', true],
      ['1.21.10', '1.21.9', false],
      ['1.17', '1.17.0', false],
      ['1.21', '1.21.1', true],
      ['unknown', '1.21.3', false],
    ] as const) {
      fixture(
        profile({ platform: { name: 'Paper', minecraftVersion: running } }),
        [latest]
      );
      expect(
        names(await analyzeProfile(profileId)).includes('❌ Outdated')
      ).toBe(outdated);
      fixture(timings({ version: `git-Sample (MC: ${running})` }), [latest]);
      expect(
        names(await analyzeTimings(timingsId)).includes('❌ Outdated')
      ).toBe(outdated);
    }
  });
});
