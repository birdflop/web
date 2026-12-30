import type { DictOfVars, Field, OptionData } from '../types.js';
import createField from './createField.js';

export default function evalField(
  fields: Field[],
  option: OptionData[],
  option_name: string,
  plugins: DictOfVars['plugins'],
  server_properties: DictOfVars['server_properties'],
  bukkit: DictOfVars['bukkit'],
  spigot: DictOfVars['spigot'],
  paper: DictOfVars['paper'],
  pufferfish: DictOfVars['pufferfish'],
  purpur: DictOfVars['purpur']
) {
  const dict_of_vars: DictOfVars = {
    plugins,
    server_properties,
    bukkit,
    spigot,
    paper,
    pufferfish,
    purpur,
  };
  const keys = Object.keys(dict_of_vars) as (keyof DictOfVars)[];
  const missing = keys.filter((key) => {
    const value = dict_of_vars[key];
    // An empty plugin list is valid. Empty config objects stand in for missing files.
    return !value || (key !== 'plugins' && Object.keys(value).length === 0);
  });

  for (const data of option) {
    const matches = data.expressions.every((expression) => {
      if (missing.some((key) => expression.vars.includes(key))) return false;
      try {
        return expression.bool(dict_of_vars);
      } catch (err) {
        // Older and partial reports can omit nested settings.
        if (!(err instanceof TypeError)) console.error(err);
        return false;
      }
    });
    if (
      !matches ||
      keys.some((key) => !dict_of_vars[key] && data.value.includes(key))
    )
      continue;
    fields.push(createField({ ...data, name: option_name }));
  }
}
