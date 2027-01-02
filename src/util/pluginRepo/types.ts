export const PLATFORMS = {
  paper: 'Paper',
  folia: 'Folia',
  purpur: 'Purpur',
  spigot: 'Spigot',
  velocity: 'Velocity',
} as const;
export type Platform = keyof typeof PLATFORMS;

export const CATEGORIES = {
  admin: 'Admin Tools',
  chat: 'Chat',
  economy: 'Economy',
  gameplay: 'Gameplay',
  library: 'Library',
  minigames: 'Minigames',
  mobs: 'Mobs',
  optimization: 'Optimization',
  protection: 'Protection',
  utility: 'Utility',
  world: 'World',
} as const;
export type Category = keyof typeof CATEGORIES;

export const LICENSES = [
  'MIT',
  'Apache-2.0',
  'GPL-3.0',
  'AGPL-3.0',
  'LGPL-3.0',
  'MPL-2.0',
  'All Rights Reserved',
] as const;
export type License = (typeof LICENSES)[number];

/** Newest first. */
export const GAME_VERSIONS = [
  '26.4.1',
  '26.4',
  '26.3',
  '26.2',
  '26.1.2',
  '26.1.1',
  '26.1',
  '1.21.11',
  '1.21.10',
  '1.21.9',
  '1.21.8',
  '1.21.7',
  '1.21.6',
  '1.21.5',
  '1.21.4',
  '1.21.3',
  '1.21.2',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.5',
  '1.20.4',
  '1.20.3',
  '1.20.2',
  '1.20.1',
  '1.20',
  '1.19.4',
  '1.18.2',
  '1.17.1',
  '1.16.5',
] as const;
export type GameVersion = (typeof GAME_VERSIONS)[number];

export type Channel = 'release' | 'beta' | 'alpha';

export interface PluginVersion {
  number: string;
  channel: Channel;
  id: number;
  /** ISO date. */
  published: string;
  gameVersions: GameVersion[];
  /** Expected to run on game versions newer than the listed ones. */
  forwardCompatible: boolean;
  platforms: Platform[];
  downloads: number;
  /** Bytes. */
  size: number;
  sha512: string;
  fileName: string;
  changes: string[];
  /** Plugin names, as the jar lists them. */
  requires: string[];
  optional: string[];
}

export interface PluginLinks {
  source?: string;
  issues?: string;
  wiki?: string;
  discord?: string;
}

export interface RepoPlugin {
  id: number;
  slug: string;
  name: string;
  author: string;
  summary: string;
  /** Markdown. */
  body: string;
  categories: Category[];
  license: License;
  downloads: number;
  /** ISO dates. */
  created: string;
  updated: string;
  /** Newest first. */
  versions: PluginVersion[];
  links: PluginLinks;
}

/** What an author writes about a plugin. */
export interface PluginDetails {
  name: string;
  summary: string;
  body: string;
  license: License | '';
  categories: Category[];
  links: Required<PluginLinks>;
}

/** What an author writes about one version. */
export interface VersionDetails {
  number: string;
  channel: Channel;
  gameVersions: GameVersion[];
  forwardCompatible: boolean;
  platforms: Platform[];
  changes: string;
  fileName: string;
  requires: string[];
  optional: string[];
}

export const LIMITS = {
  name: 40,
  summary: 140,
  minSummary: 20,
  body: 50_000,
  minBody: 80,
  categories: 3,
  versionNumber: 32,
  changes: 4000,
  link: 300,
  dependencies: 50,
  jarBytes: 25 * 1024 * 1024,
};
