import type { Field } from '../types.js';

async function latestMinecraftVersion(): Promise<string | undefined> {
  try {
    const response = await fetch('https://api.purpurmc.org/v2/purpur', {
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return;
    const data = (await response.json()) as { versions?: unknown } | null;
    if (!Array.isArray(data?.versions)) return;
    const latest: unknown = data.versions.at(-1);
    if (typeof latest === 'string') return latest.trim() || undefined;
  } catch {
    // The optional release check should never prevent local analysis.
    return;
  }
}

export async function versionWarning(
  version: string | undefined,
  label = version
): Promise<Field | undefined> {
  if (!version) return;
  const latest = await latestMinecraftVersion();
  if (!latest || version === latest) return;

  return {
    name: '❌ Outdated',
    value: `You are using \`${label}\`. Update to \`${latest}\`.`,
    buttons: [
      { text: 'Paper', url: 'https://papermc.io' },
      {
        text: 'Pufferfish',
        url: 'https://ci.pufferfish.host/job/Pufferfish-1.19/',
      },
      { text: 'Purpur', url: 'https://purpurmc.org' },
    ],
  };
}
