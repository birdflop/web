import type { Field } from '../types.js';
import createField from './createField.js';
import evaluateSettings from './evalField.js';
import { analyzeJvmFlags } from './jvmFlags.js';
import {
  checkVersion,
  positiveNumber,
  processingError,
  readReport,
  record,
  reportPlugins,
} from './reportData.js';
import servers from '../configs/servers.js';

const supportedPlatforms = ['paper', 'bukkit'];

export default async function analyzeProfile(id: string): Promise<Field[]> {
  const metadata = await readReport('spark', id);
  const configs = record(metadata?.serverConfigurations);
  if (!metadata || !configs) return processingError('Spark profile');

  const platform = record(metadata.platform);
  if (
    typeof platform?.name === 'string' &&
    !supportedPlatforms.includes(platform.name.toLowerCase())
  ) {
    return [
      {
        name: '❌ Processing Error',
        value:
          'This Spark profile uses a platform that Birdflop does not support.',
      },
    ];
  }

  const plugins = reportPlugins(metadata.sources);
  const system = record(metadata.systemStatistics);
  const java = record(system?.java);
  const threads = positiveNumber(record(system?.cpu)?.threads);
  if (
    !threads &&
    typeof java?.vmArgs !== 'string' &&
    !plugins.length &&
    !Object.keys(configs).length
  ) {
    return processingError('Spark profile');
  }

  const fields = await checkVersion(platform?.minecraftVersion);
  const brand = platform?.brand;
  if (typeof brand === 'string') {
    for (const server of servers().servers) {
      if (brand.includes(server.name)) fields.push(createField(server));
    }
  }

  if (typeof java?.vmArgs === 'string') {
    const players = positiveNumber(
      record(metadata.platformStatistics)?.playerCount
    );
    fields.push(
      ...analyzeJvmFlags(
        java.vmArgs,
        typeof java.version === 'string' ? java.version : '',
        players ?? 0
      )
    );
  }
  if (threads && threads <= 2)
    fields.push({
      name: '❌ Threads',
      value: `You only have ${threads} thread(s).`,
      buttons: [
        { text: 'Find a better host', url: 'https://www.birdflop.com' },
      ],
    });

  fields.push(...evaluateSettings('spark', configs, plugins));

  plugins.forEach((plugin) => {
    if (plugin.authors && plugin.authors.toLowerCase().includes('songoda')) {
      if (plugin.name == 'EpicHeads')
        fields.push({
          name: '❌ EpicHeads',
          value:
            'This plugin was made by Songoda. Songoda is sketchy. You should find an alternative such as [HeadsPlus](https://spigotmc.org/resources/headsplus-»-1-8-1-16-4.40265/) or [HeadDatabase](https://www.spigotmc.org/resources/head-database.14280/).',
          inline: true,
        });
      else if (plugin.name == 'UltimateStacker')
        fields.push({
          name: '❌ UltimateStacker',
          value:
            'Stacking plugins actually causes more lag.\nRemove UltimateStacker.',
          inline: true,
        });
      else
        fields.push({
          name: `❌ ${plugin.name}`,
          value:
            'This plugin was made by Songoda. Songoda is sketchy. You should find an alternative.',
          inline: true,
        });
    }
  });

  if (fields.length == 0) {
    return [
      { name: '✅ All good', value: 'Analyzed with no recommendations.' },
    ];
  }

  return fields;
}
