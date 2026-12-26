import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { analyzeProfile, analyzeTimings } from '../src/index.js';

const metadata = {
  platform: { name: 'Paper', brand: 'Paper', minecraftVersion: '1.21.1' },
  serverConfigurations: {},
  systemStatistics: {
    java: { version: '21', vmArgs: '-Xmx8G' },
    cpu: { threads: 2 },
  },
  platformStatistics: { playerCount: 3 },
};
const timingsMaster = {
  version: 'git-Paper-109 (MC: 1.21.1)',
  system: { timingcost: '20', flags: '-Xmx8G', jvmversion: '21', cpu: '2' },
};

function mockReport(report: unknown, status = 200) {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(report, { status }))
    .mockResolvedValueOnce(Response.json({ versions: ['1.21.1'] }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each([
  { label: 'Spark', analyze: analyzeProfile, sample: { metadata } },
  { label: 'Timings', analyze: analyzeTimings, sample: { timingsMaster } },
])('$label reports', ({ analyze, sample }) => {
  it('retains CPU checks without plugin or configuration details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockReport(sample);
    const fields = await analyze('example');
    expect(fields.some((field) => field.name === '❌ Threads')).toBe(true);
    expect(log).not.toHaveBeenCalled();
  });

  it('returns a processing error for an HTTP error with a JSON body', async () => {
    const fetch = mockReport(sample, 503);
    const fields = await analyze('example');
    expect(fields[0].name).toBe('❌ Processing Error');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([null, {}, { error: 'invalid' }])(
    'handles an invalid response %j',
    async (data) => {
      mockReport(data);
      const fields = await analyze('example');
      expect(fields[0].name).toBe('❌ Processing Error');
    }
  );
});

it('reports unreadable embedded Spark configurations without throwing', async () => {
  mockReport({
    metadata: {
      ...metadata,
      sources: {},
      serverConfigurations: { 'spigot.yml': '[' },
    },
  });
  const fields = await analyzeProfile('test');
  expect(fields[0].name).toBe('❌ Processing Error');
});

it('handles missing and zero-length Timings samples', async () => {
  mockReport({
    timingsMaster: {
      ...timingsMaster,
      plugins: {},
      data: [
        { minuteReports: [] },
        { minuteReports: [{ ticks: { timedTicks: 0, playerTicks: 2 } }] },
        { minuteReports: [{ ticks: { timedTicks: 20, playerTicks: 60 } }] },
      ],
    },
  });
  const fields = await analyzeTimings('test');
  expect(fields.some((field) => field.name === '❌ Threads')).toBe(true);
});

it('still applies available rules in a partial profile and skips missing nested settings', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mockReport({
    metadata: {
      ...metadata,
      serverConfigurations: {
        'server.properties': JSON.stringify({
          'network-compression-threshold': '128',
        }),
        'spigot.yml': JSON.stringify({ settings: { bungeecord: 'false' } }),
      },
    },
  });
  const fields = await analyzeProfile('example');
  expect(
    fields.some((field) => field.name === '❌ network-compression-threshold')
  ).toBe(true);
  expect(log).not.toHaveBeenCalled();
});

it('ignores incomplete plugin entries and handlers', async () => {
  mockReport({
    timingsMaster: {
      ...timingsMaster,
      plugins: { missing: null, test: { name: 'sample', authors: ['one'] } },
      idmap: { handlerMap: { broken: null } },
    },
  });
  const fields = await analyzeTimings('example');
  expect(fields.some((field) => field.name === '❌ Threads')).toBe(true);
});
