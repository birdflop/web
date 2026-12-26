import { environmentOptions, flagOptions, softwareOptionsFlags } from '.';
import { operatingSystem } from './environment/operatingSystem';
import { serverType } from './environment/serverType';
import { extraFlags } from './flags';
import { flagsDefaults, type flagsSchema } from './generateResult';

type Platform = Pick<flagsSchema, 'serverType' | 'operatingSystem'>;

export function supportsToggle(
  platform: Platform,
  toggle: 'gui' | 'variables' | 'autoRestart'
) {
  return (
    operatingSystem[platform.operatingSystem].config.includes(toggle) &&
    serverType[platform.serverType].config.includes(toggle)
  );
}

export function availableFlags(server: flagsSchema['serverType']) {
  return flagOptions.filter((option) =>
    serverType[server].flags.some((flag) => flag === option.value)
  );
}

function optionKey<T extends string>(
  options: Record<T, unknown>,
  value: unknown,
  fallback: T
) {
  return typeof value === 'string' && Object.hasOwn(options, value)
    ? (value as T)
    : fallback;
}

/** Keep menu changes and restored settings consistent with the selected generator. */
function compatibleSettings(input: Record<string, unknown>) {
  const platform = {
    operatingSystem: optionKey(
      environmentOptions,
      input.operatingSystem,
      flagsDefaults.operatingSystem
    ),
    serverType: optionKey(
      softwareOptionsFlags,
      input.serverType,
      flagsDefaults.serverType
    ),
  };
  const profile = serverType[platform.serverType];
  const flags =
    profile.flags.find((f) => f === input.flags) ?? profile.default.flags;
  const requested: readonly unknown[] | undefined = Array.isArray(
    input.extraFlags
  )
    ? input.extraFlags
    : profile.default.extraFlags;
  return {
    ...platform,
    flags,
    extraFlags: (profile.extraFlags ?? []).filter(
      (id) => requested?.includes(id) && extraFlags[id].supports.includes(flags)
    ),
    gui: supportsToggle(platform, 'gui') && input.gui === true,
    variables:
      supportsToggle(platform, 'variables') && input.variables === true,
    autoRestart:
      supportsToggle(platform, 'autoRestart') && input.autoRestart === true,
  };
}

export function selectFlagOption(
  store: flagsSchema,
  key: keyof Platform | 'flags',
  value: string
) {
  Object.assign(store, compatibleSettings({ ...store, [key]: value }));
}

export function restoreFlagSettings(
  input: Record<string, unknown>
): flagsSchema {
  const { memory, calcOverhead, fileName } = input;
  return {
    ...flagsDefaults,
    ...compatibleSettings(input),
    memory:
      typeof memory === 'number' &&
      memory >= 1 &&
      memory <= 32 &&
      Number.isInteger(memory * 2)
        ? memory
        : flagsDefaults.memory,
    calcOverhead:
      typeof calcOverhead === 'boolean'
        ? calcOverhead
        : flagsDefaults.calcOverhead,
    // A shared URL must only supply a literal JAR name to the generated script.
    fileName:
      typeof fileName === 'string' &&
      /^[\p{L}\p{N}_.+-]+\.jar$/iu.test(fileName)
        ? fileName
        : flagsDefaults.fileName,
  };
}
