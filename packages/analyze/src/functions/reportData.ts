import type { AnalyzePlugin, Field } from '../types.js';

export async function fetchReport<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

export function reportError(
  kind: 'Spark profile' | 'Timings report',
  reason: unknown
): Field[] {
  const detail = reason instanceof Error ? reason.message : String(reason);
  return [
    {
      name: '❌ Processing Error',
      value: `Birdflop cannot process this ${kind}. ${detail}`,
    },
  ];
}

export function reportPlugins(sources?: Record<string, AnalyzePlugin>) {
  return Object.values(sources ?? {}).filter(
    (plugin) => typeof plugin?.name === 'string'
  );
}

export function sparkConfig<T>(value?: string): T {
  if (!value) return {} as T;
  const config: unknown = JSON.parse(value);
  if (!config || typeof config !== 'object' || Array.isArray(config))
    throw new Error('Invalid server configuration.');
  return config as T;
}
