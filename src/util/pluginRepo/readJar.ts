import JSZip from 'jszip';
import yaml from 'yaml';
import { PLATFORMS, type Platform } from './types';

export interface JarInfo {
  fileName: string;
  size: number;
  sha512: string;
  name?: string;
  version?: string;
  description?: string;
  apiVersion?: string;
  platforms: Platform[];
  requires: string[];
  optional: string[];
}

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string')
    : [];

const text = (value: unknown): string | undefined =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : undefined;

/** Paper's own dependency format: { server: { Vault: { required: true } } } */
function paperDependencies(value: unknown) {
  const server = (value as { server?: unknown } | undefined)?.server;
  const entries = Object.entries(
    (server ?? {}) as Record<string, { required?: boolean } | null>
  );
  return {
    requires: entries.filter(([, d]) => d?.required !== false).map(([n]) => n),
    optional: entries.filter(([, d]) => d?.required === false).map(([n]) => n),
  };
}

/** Reads a plugin's own description of itself out of its jar, in the browser. */
export async function readJar(file: File): Promise<JarInfo> {
  const bytes = await file.arrayBuffer();
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new Error(`${file.name} isn't a valid jar.`);
  }

  const digest = new Uint8Array(await crypto.subtle.digest('SHA-512', bytes));
  const base = {
    fileName: file.name,
    size: file.size,
    sha512: Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join(''),
  };

  const velocity = await zip.file('velocity-plugin.json')?.async('string');
  const paper = await zip.file('paper-plugin.yml')?.async('string');
  const bukkit = await zip.file('plugin.yml')?.async('string');
  if (!velocity && !paper && !bukkit)
    throw new Error(
      `${file.name} has no plugin.yml, paper-plugin.yml, or velocity-plugin.json.`
    );

  let meta: Record<string, unknown>;
  try {
    meta = (yaml.parse((paper ?? bukkit ?? velocity)!) ?? {}) as typeof meta;
  } catch {
    throw new Error(`The plugin description in ${file.name} can't be read.`);
  }

  const platforms: Platform[] = [];
  if (paper || bukkit) platforms.push('paper', 'purpur');
  if (bukkit) platforms.push('spigot');
  if (meta['folia-supported'] === true) platforms.push('folia');
  if (velocity) platforms.push('velocity');

  const dependencies = paper
    ? paperDependencies(meta.dependencies)
    : {
        requires: strings(meta.depend),
        optional: strings(meta.softdepend),
      };

  return {
    ...base,
    name: text(meta.name),
    version: text(meta.version),
    description: text(meta.description),
    apiVersion: text(meta['api-version']),
    platforms: (Object.keys(PLATFORMS) as Platform[]).filter((p) =>
      platforms.includes(p)
    ),
    ...dependencies,
  };
}
