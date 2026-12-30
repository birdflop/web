import type {
  AnalyzePlugin,
  DictOfVars,
  Expression,
  Field,
  FieldOption,
} from '../types.js';
import createField from './createField.js';
import { record } from './reportData.js';
import bukkit from '../configs/bukkit.js';
import paperPlugins from '../configs/plugins/paper.js';
import purpurPlugins from '../configs/plugins/purpur.js';
import profilePaper from '../configs/profile/paper.js';
import purpur from '../configs/purpur.js';
import properties from '../configs/server.properties.js';
import spigot from '../configs/spigot.js';
import paper27 from '../configs/timings/paper-27.js';
import paper28 from '../configs/timings/paper-28.js';
import pufferfish from '../configs/timings/pufferfish.js';

type Rule = Omit<FieldOption, 'name'> & { expressions?: Expression[] };
type Rules = Record<string, Rule | Rule[]>;

/** Spark stores each file as JSON text. Timings already has objects. Parse
 * them independently so a missing or broken file affects only its own rules. */
function config<T extends object>(value: unknown): T {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return {} as T;
    }
  }
  return (record(value) ?? {}) as T;
}

export default function evaluateSettings(
  source: 'spark' | 'timings',
  files: Record<string, unknown>,
  plugins: AnalyzePlugin[]
): Field[] {
  const spark = source === 'spark';
  const paperFile = spark
    ? files['paper/']
    : (files.paper ?? files.paperspigot);
  const purpurFile = spark ? files['purpur.yml'] : files.purpur;
  const inputs: DictOfVars = {
    plugins,
    server_properties: config(files['server.properties']),
    bukkit: config(spark ? files['bukkit.yml'] : files.bukkit),
    spigot: config(spark ? files['spigot.yml'] : files.spigot),
    paper: config(paperFile),
    pufferfish: config(files.pufferfish),
    purpur: config(purpurFile),
  };

  const available = new Set(
    Object.entries(inputs)
      .filter(
        ([name, value]) => name === 'plugins' || Object.keys(value).length > 0
      )
      .map(([name]) => name)
  );

  const fields: Field[] = [];
  function evaluate(rules: Rules, installed?: Set<string>) {
    for (const [name, options] of Object.entries(rules)) {
      if (installed && !installed.has(name)) continue;
      for (const rule of Array.isArray(options) ? options : [options]) {
        const matches = rule.expressions?.every(
          ({ vars, bool }) =>
            vars.every((key) => available.has(key)) && bool(inputs)
        );
        if (matches !== false) fields.push(createField({ ...rule, name }));
      }
    }
  }

  const installed = new Set(plugins.map((plugin) => plugin.name));
  if (paperFile) evaluate(paperPlugins(), installed);
  if (purpurFile) evaluate(purpurPlugins(), installed);

  evaluate(properties());
  evaluate(bukkit());
  evaluate(spigot());
  evaluate(
    spark ? profilePaper() : inputs.paper._version ? paper28() : paper27()
  );
  if (!spark) evaluate(pufferfish());
  evaluate(purpur());
  return fields;
}
