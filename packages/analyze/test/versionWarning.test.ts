import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { analyzeProfile, analyzeTimings } from '../src/index.js';

const spark = {
  metadata: {
    platform: { name: 'Paper', brand: 'Paper', minecraftVersion: '1.21.1' },
    serverConfigurations: {},
    sources: {},
    systemStatistics: {
      java: { version: '21', vmArgs: '-Xmx8G' },
      cpu: { threads: 2 },
    },
    platformStatistics: { playerCount: 3 },
  },
};
const timings = {
  timingsMaster: {
    version: 'git-Paper-109 (MC: 1.21.1)',
    config: {},
    plugins: {},
    system: { timingcost: '20', flags: '-Xmx8G', jvmversion: '21', cpu: '2' },
  },
};

// Isolate version checks from unrelated plugin configuration rules.
vi.mock('../src/functions/evalField.js', () => ({ default: () => [] }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([
  { label: 'Spark', analyze: analyzeProfile, report: spark },
  { label: 'Timings', analyze: analyzeTimings, report: timings },
])('$label version checks', ({ analyze, report }) => {
  it.each([
    ['offline', () => Promise.reject(new Error('offline'))],
    [
      'an HTTP error',
      () =>
        Promise.resolve(Response.json({ versions: ['1.22'] }, { status: 503 })),
    ],
    ['invalid JSON', () => Promise.resolve(new Response('Unavailable'))],
    ['missing versions', () => Promise.resolve(Response.json({}))],
    [
      'a blank version',
      () => Promise.resolve(Response.json({ versions: [' '] })),
    ],
    ['an empty list', () => Promise.resolve(Response.json({ versions: [] }))],
  ] as const)('preserves the report with %s', async (_, reply) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json(report))
      .mockImplementationOnce(reply);
    vi.stubGlobal('fetch', fetch);
    const fields = await analyze('test');
    expect(fields).toContainEqual(
      expect.objectContaining({ name: '❌ Threads' })
    );
    expect(fields.some((field) => field.name === '❌ Outdated')).toBe(false);
    expect(fetch).toHaveBeenLastCalledWith(
      'https://api.purpurmc.org/v2/purpur',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('does not flag the current release', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(report))
        .mockResolvedValueOnce(Response.json({ versions: ['1.21.1'] }))
    );
    const fields = await analyze('test');
    expect(fields.some((field) => field.name === '❌ Outdated')).toBe(false);
  });

  it('keeps update advice when a different release is available', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(report))
        .mockResolvedValueOnce(
          Response.json({ versions: ['1.21.1', '1.21.2'] })
        )
    );
    const fields = await analyze('test');
    expect(
      fields.find((field) => field.name === '❌ Outdated')?.value
    ).toContain('1.21.2');
  });
});

it('skips version lookup for a Timings report without an MC version marker', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(
    Response.json({
      timingsMaster: { ...timings.timingsMaster, version: 'Paper' },
    })
  );
  vi.stubGlobal('fetch', fetch);
  const fields = await analyzeTimings('test');
  expect(fields.some((field) => field.name === '❌ Threads')).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});
