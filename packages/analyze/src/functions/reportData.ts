import type { AnalyzePlugin, Field } from '../types.js';
import { isReportId } from './reportLink.js';

export function record(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function reportPlugins(value: unknown): AnalyzePlugin[] {
  const plugins: AnalyzePlugin[] = [];
  for (const source of Object.values(record(value) ?? {})) {
    const plugin = record(source);
    if (!plugin || typeof plugin.name !== 'string') continue;
    const authors = Array.isArray(plugin.authors)
      ? plugin.authors.filter((name) => typeof name === 'string').join(', ')
      : plugin.authors;
    plugins.push({
      name: plugin.name,
      authors: typeof authors === 'string' ? authors : '',
    });
  }
  return plugins;
}

export function positiveNumber(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

async function json(url: string, timeout: number) {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) return;
    return record(await response.json());
  } catch {
    // A public report can expire or contain unreadable data.
    return;
  }
}

export async function readReport(kind: 'spark' | 'timings', id: string) {
  if (!isReportId(id)) return;
  const url =
    kind === 'spark'
      ? `https://spark.lucko.me/${id}?raw=1`
      : `https://timings.aikar.co/data.php?id=${id}`;
  const body = await json(url, 15_000);
  return record(kind === 'spark' ? body?.metadata : body?.timingsMaster);
}

export function processingError(report: string): Field[] {
  return [
    {
      name: '❌ Processing Error',
      value: `Birdflop could not read this ${report}. Check the link or generate a new report.`,
    },
  ];
}

function release(value: unknown) {
  if (typeof value !== 'string' || !/^\d+\.\d+(?:\.\d+)?$/.test(value)) return;
  const [major, minor, patch = 0] = value.split('.').map(Number);
  return [major, minor, patch];
}

/** Version advice is optional. A failed lookup, unknown format or newer
 * server should never block the other checks or suggest a downgrade. */
export async function checkVersion(running: unknown): Promise<Field[]> {
  const current = release(running);
  if (!current) return [];
  const data = await json('https://api.purpurmc.org/v2/purpur', 3000);
  if (!Array.isArray(data?.versions)) return [];
  const latest = data.versions.at(-1);
  const target = release(latest);
  if (!target) return [];
  const first = current.findIndex((part, i) => part !== target[i]);
  if (first === -1 || current[first] > target[first]) return [];
  return [
    {
      name: '❌ Outdated',
      value: `You are using \`${running}\`. Update to \`${latest}\`.`,
      buttons: [
        { text: 'Paper', url: 'https://papermc.io' },
        {
          text: 'Pufferfish',
          url: 'https://ci.pufferfish.host/job/Pufferfish-1.19/',
        },
        { text: 'Purpur', url: 'https://purpurmc.org' },
      ],
    },
  ];
}
