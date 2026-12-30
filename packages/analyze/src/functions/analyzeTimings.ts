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

function peakPlayers(data: unknown) {
  let peak = 0;
  if (!Array.isArray(data)) return peak;
  for (const interval of data) {
    const minutes = record(interval)?.minuteReports;
    if (!Array.isArray(minutes)) continue;
    for (const minute of minutes) {
      const ticks = record(record(minute)?.ticks);
      const duration = positiveNumber(ticks?.timedTicks);
      const players = positiveNumber(ticks?.playerTicks);
      if (duration && players) peak = Math.max(peak, players / duration);
    }
  }
  return peak;
}

export default async function analyzeTimings(id: string): Promise<Field[]> {
  const report = await readReport('timings', id);
  if (!report) return processingError('Paper Timings report');

  const configs = record(report.config) ?? {};
  const plugins = reportPlugins(report.plugins);
  const system = record(report.system);
  const timingCost = positiveNumber(system?.timingcost) ?? 0;
  const cpu = positiveNumber(system?.cpu);
  const flags = system?.flags;
  const handlers = record(record(report.idmap)?.handlerMap) ?? {};
  if (
    !timingCost &&
    !cpu &&
    typeof flags !== 'string' &&
    !plugins.length &&
    !Object.keys(configs).length &&
    !Object.keys(handlers).length
  ) {
    return processingError('Paper Timings report');
  }

  const fields: Field[] = [];
  if (timingCost > 300) {
    fields.push({
      name: '❌ Timingcost',
      value: `Your timingcost is ${timingCost}. Your cpu is overloaded and/or slow.`,
      buttons: [
        { text: 'Find a better host', url: 'https://www.birdflop.com' },
      ],
    });
  }

  const version = typeof report.version === 'string' ? report.version : '';
  const running = /\(MC:\s*([^)]+)\)/.exec(version)?.[1] ?? version;
  fields.push(...(await checkVersion(running)));
  for (const server of servers().servers) {
    if (version.includes(server.name)) fields.push(createField(server));
  }

  if (typeof flags === 'string') {
    const java =
      typeof system?.jvmversion === 'string' ? system.jvmversion : '';
    fields.push(...analyzeJvmFlags(flags, java, peakPlayers(report.data)));
  }
  if (cpu && cpu <= 2)
    fields.push({
      name: '❌ Threads',
      value: `You only have ${cpu} thread(s).`,
      buttons: [
        { text: 'Find a better host', url: 'https://www.birdflop.com' },
      ],
    });

  for (const handler of Object.values(handlers)) {
    const name = record(handler)?.name;
    if (typeof name !== 'string') continue;
    const match = /^Command Function - (.+):tick$/.exec(name);
    if (match) {
      fields.push({
        name: `❌ ${match[1]}`,
        value: 'This datapack uses command functions which are laggy.',
      });
    }
  }

  fields.push(...evaluateSettings('timings', configs, plugins));

  plugins.forEach((plugin) => {
    if (plugin.authors && plugin.authors.toLowerCase().includes('songoda')) {
      if (plugin.name == 'EpicHeads')
        fields.push({
          name: '❌ EpicHeads',
          value:
            'This plugin was made by Songoda. Songoda is sketchy. You should find an alternative.',
          buttons: [
            {
              text: 'HeadsPlus',
              url: 'https://spigotmc.org/resources/headsplus-»-1-8-1-16-4.40265/',
            },
            {
              text: 'HeadDatabase',
              url: 'https://www.spigotmc.org/resources/head-database.14280/',
            },
          ],
        });
      else if (plugin.name == 'UltimateStacker')
        fields.push({
          name: '❌ UltimateStacker',
          value:
            'Stacking plugins actually cause more lag.\nRemove UltimateStacker.',
        });
      else
        fields.push({
          name: `❌ ${plugin.name}`,
          value:
            'This plugin was made by Songoda. Songoda is sketchy. You should find an alternative.',
        });
    }
  });

  const worlds = record(configs.__________WORLDS__________) ?? {};
  const highCramming = Object.values(worlds).some((world) => {
    const rules = record(record(world)?.gamerules);
    return (positiveNumber(rules?.maxEntityCramming) ?? 0) >= 24;
  });
  if (highCramming)
    fields.push({
      name: '❌ maxEntityCramming',
      value:
        'Decrease this by running the /gamerule command in each world.\nRecommended: 8.',
    });

  if (timingCost > 500) {
    const suggestions = fields.length - 1;
    return [
      {
        name: '❌ Timingcost (CRITICAL)',
        value: `Your timingcost is ${timingCost}. This value would be at most 200 on a reasonable server. Your cpu is critically overloaded and/or slow. Hiding ${suggestions} comparatively negligible suggestions until you resolve this fundamental problem.`,
        buttons: [
          { text: 'Find a better host', url: 'https://www.birdflop.com' },
        ],
      },
    ];
  }

  if (fields.length == 0) {
    return [
      { name: '✅ All good', value: 'Analyzed with no recommendations.' },
    ];
  }

  return fields;
}
