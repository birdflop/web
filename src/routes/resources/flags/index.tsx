import {
  component$,
  useStore,
  useTask$,
  isBrowser,
  Fragment,
} from '@qwik.dev/core';
import { routeLoader$ } from '@qwik.dev/router';
import {
  Toggle,
  SelectMenu,
  RangeInput,
  Label,
  Dropdown,
} from '@luminescent/ui-qwik';

import { inlineTranslate } from 'qwik-speak';
import { getCookies, setCookies } from '~/util/dataUtils';
import { flagsDefaults, generateResult } from '~/util/flags/generateResult';
import type { AvailableFlags } from '~/util/flags/flags';
import { extraFlags as extFlags } from '~/util/flags/flags';
import { serverType as srvType } from '~/util/flags/environment/serverType';
import Box from 'lucide-icons-qwik/icons/Box';
import Code from 'lucide-icons-qwik/icons/Code';
import CircleHelp from 'lucide-icons-qwik/icons/CircleHelp';
import Download from 'lucide-icons-qwik/icons/Download';
import RefreshCw from 'lucide-icons-qwik/icons/RefreshCw';
import SquareTerminal from 'lucide-icons-qwik/icons/SquareTerminal';
import Flag from 'lucide-icons-qwik/icons/Flag';
import MemoryStick from 'lucide-icons-qwik/icons/MemoryStick';
import { defaultDescription, generateHead } from '~/root';
import { deepTrack } from '~/util/track';
import Output from '~/components/Elements/Output';
import PencilLine from 'lucide-icons-qwik/icons/PencilLine';
import HardDrive from 'lucide-icons-qwik/icons/HardDrive';
import { environmentOptions, flagOptions, softwareOptions } from '~/util/flags';
import {
  downloadStartScript,
  getScriptDownloadInfo,
} from '~/util/flags/downloadScript';

export const useCookies = routeLoader$(({ cookie, url }) => {
  const cookies = getCookies(cookie, 'parsed', url.searchParams);
  return cookies;
});

export default component$(() => {
  const t = inlineTranslate();

  const configOptions = {
    gui: {
      icon: SquareTerminal,
      label: t('flags.gui.label@@No GUI'),
      description: t(
        'flags.gui.description@@Whether to display the built-in server management GUI.'
      ),
      disable: ['pterodactyl', 'velocity', 'waterfall'],
    },
    variables: {
      icon: Code,
      label: t('flags.variables.label@@Use Variables'),
      description: t(
        'flags.variables.description@@Whether to use environment variables within the script to define memory, file name, and other commonly changed elements.'
      ),
      disable: [] as string[],
    },
    autoRestart: {
      icon: RefreshCw,
      label: t('flags.autoRestart.label@@Auto-restart'),
      description: t(
        'flags.autoRestart.description@@Whether to automatically restart after it is stopped.'
      ),
      disable: [] as string[],
    },
  };

  const extraFlagsOptions = {
    vectors: {
      icon: Box,
      label: t('flags.extraFlags.vectors.label@@Modern Vectors'),
      description: t(
        'flags.extraFlags.vectors.description@@Enables SIMD operations to optimize map item rendering on Pufferfish and its forks.'
      ),
    },
    benchmarkedGraalVM: {
      icon: Box,
      label: t(
        'flags.extraFlags.benchmarkedGraalVM.label@@Benchmarked (GraalVM)'
      ),
      description: t(
        'flags.extraFlags.benchmarkedGraalVM.description@@Additional performance flags for Benchmarked (G1GC) exclusive to GraalVM users.'
      ),
    },
    meowiceGraalVM: {
      icon: Box,
      label: t(
        "flags.extraFlags.meowiceGraalVM.label@@MeowIce's Flags (GraalVM)"
      ),
      description: t(
        "flags.extraFlags.meowiceGraalVM.description@@Additional performance flags for MeowIce's Flags exclusive to GraalVM users."
      ),
    },
  };

  const cookies = useCookies().value;
  const flagsStore = useStore(
    {
      ...flagsDefaults,
      ...cookies,
    },
    { deep: true }
  );

  useTask$(({ track }) => {
    if (isBrowser) setCookies('parsed', flagsStore);
    deepTrack(track, flagsStore);
  });
  const CurrentSoftware = softwareOptions[flagsStore.serverType];
  const CurrentEnvironment = environmentOptions[flagsStore.operatingSystem];
  const generatedScript = generateResult(flagsStore).script ?? '';
  const downloadInfo = getScriptDownloadInfo(
    flagsStore.operatingSystem,
    generatedScript
  );

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Flag size={32} />
        {t('nav.resources.flags.title@@Flags Generator')}
      </h1>
      <p class="page-intro">
        {t(
          'nav.resources.flags.description@@A simple script generator to start your Minecraft servers with optimal flags'
        )}
      </p>

      <div class="my-6 flex flex-wrap justify-between gap-4 *:flex-1">
        <div class="flex flex-col gap-2">
          <div class="flex flex-col gap-1">
            <Label for="file-name" label={t('flags.fileName.label@@File Name')}>
              <PencilLine size={16} q:slot="before-label" />
              <input
                class="lum-input"
                id="file-name"
                value={flagsStore.fileName}
                placeholder="server.jar"
                onChange$={(e, el) => {
                  if (el.value.replace(/ /g, '') == '') return;
                  if (!el.value.endsWith('.jar')) {
                    el.value += '.jar';
                  }
                  flagsStore.fileName = el.value;
                }}
              />
            </Label>
            <p class="text-lum-text-secondary text-sm">
              {t(
                'flags.fileName.description@@The name of the file that will be used to start your server.'
              )}
            </p>
          </div>
          <div class="flex gap-2">
            <div class="flex flex-col gap-1">
              <Label for="os" label={t('flags.environment.label@@Environment')}>
                <HardDrive size={16} q:slot="before-label" />
                <SelectMenu
                  id="os"
                  class="flex w-full items-center"
                  onChange$={(e, el) => {
                    flagsStore.operatingSystem =
                      el.value as typeof flagsStore.operatingSystem;
                  }}
                  values={Object.entries(environmentOptions).map(
                    ([key, option]) => ({
                      name: option.name,
                      value: key,
                    })
                  )}
                  value={flagsStore.operatingSystem}
                >
                  {Object.entries(environmentOptions).map(([key, Option]) => (
                    <Option.icon key={key} size={20} q:slot={`before-${key}`} />
                  ))}
                  <CurrentEnvironment.icon size={20} q:slot="dropdown-before" />
                </SelectMenu>
              </Label>
              <p class="text-lum-text-secondary text-sm">
                {t(
                  'flags.environment.description@@The operating system that the server runs on.'
                )}
              </p>
            </div>
            <div class="flex flex-col gap-1">
              <Label for="software" label={t('flags.software.label@@Software')}>
                <Box size={16} q:slot="before-label" />
                <SelectMenu
                  id="software"
                  class="w-full"
                  onChange$={(e, el) => {
                    flagsStore.serverType =
                      el.value as typeof flagsStore.serverType;
                  }}
                  values={Object.entries(softwareOptions).map(
                    ([key, option]) => ({
                      name: option.name,
                      value: key,
                    })
                  )}
                  value={flagsStore.serverType}
                >
                  {Object.entries(softwareOptions).map(([key, Option]) => (
                    <Option.icon key={key} size={20} q:slot={`before-${key}`} />
                  ))}
                  <CurrentSoftware.icon size={20} q:slot="dropdown-before" />
                </SelectMenu>
              </Label>
              <p class="text-lum-text-secondary text-sm">
                {t(
                  'flags.software.description@@The software in which your Minecraft server will run on.'
                )}
              </p>
            </div>
          </div>
          <div>
            <Label
              for="memory"
              label={`${t('flags.memory.label@@Memory')} (${flagsStore.memory} GiB)`}
            >
              <MemoryStick size={16} q:slot="before-label" />
              <RangeInput
                id="memory"
                min={1}
                max={32}
                step={0.5}
                value={flagsStore.memory}
                onInput$={(e, el) => {
                  flagsStore.memory = Number(el.value);
                }}
              />
            </Label>
            <p class="text-lum-text-secondary mt-2 text-sm">
              {t(
                'flags.memory.description@@The amount of memory (RAM) to allocate to your server.'
              )}
            </p>
            <div class="mt-3 flex flex-col gap-1">
              <Toggle
                id="calcOverhead"
                checked={flagsStore.calcOverhead}
                onClick$={(e, el) => {
                  flagsStore.calcOverhead = el.checked;
                }}
              >
                <MemoryStick />
                {t('flags.memory.calcOverhead.title@@Calculate Overhead')}
              </Toggle>
              <p class="text-sm whitespace-pre-wrap">
                {t(
                  'flags.memory.calcOverhead.description@@This is recommended to avoid out-of-memory issues on your server.\nThe formula used is 11x ÷ 12 - 1200 where x is the amount of RAM.'
                )}
              </p>
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <div class="flex w-full flex-col gap-1">
            <div class="flex items-end gap-2">
              <Label for="flags" label={t('flags.flags.label@@Flags')}>
                <Flag size={16} q:slot="before-label" />
                <SelectMenu
                  id="flags"
                  class="w-full"
                  onChange$={(e, el) =>
                    (flagsStore.flags = el.value as AvailableFlags)
                  }
                  values={flagOptions.map((option) => ({
                    name: option.name ?? t(option.translatedName),
                    value: option.value,
                  }))}
                  value={flagsStore.flags}
                />
              </Label>
              <Dropdown id="flagshelp">
                <CircleHelp size={24} q:slot="dropdown" />
                {flagOptions.map((option) => {
                  if (!option.help) return null;
                  return (
                    <a
                      key={option.value}
                      class="lum-btn lum-bg-transparent rounded-lum-1"
                      href={option.help}
                      target="_blank"
                    >
                      {option.name}
                    </a>
                  );
                })}
              </Dropdown>
            </div>
            <p class="text-lum-text-secondary text-sm">
              {t(
                "flags.description@@The collection of start arguments that typically optimize the server's performance"
              )}
            </p>
          </div>
          <div class="flex flex-col gap-2">
            <p>
              {t('flags.config.label@@Config')}
              <br />
              <span class="text-lum-text-secondary text-sm">
                {t(
                  'flags.config.description@@The various additions and modifications that can be made to your start script.'
                )}
              </span>
            </p>
            {(
              Object.entries(configOptions) as [
                keyof typeof configOptions,
                (typeof configOptions)[keyof typeof configOptions],
              ][]
            )
              .filter(([, option]) => {
                return (
                  !option.disable?.includes(flagsStore.operatingSystem) &&
                  !option.disable?.includes(flagsStore.serverType)
                );
              })
              .map(([id, option]) => (
                <div key={id} class="flex flex-col gap-1">
                  <Toggle
                    id={id}
                    checked={flagsStore[id]}
                    onClick$={(e, el) => {
                      flagsStore[id] = el.checked;
                    }}
                  >
                    <option.icon />
                    {option.label}
                  </Toggle>
                  {option.description && (
                    <p class="text-lum-text-secondary text-sm">
                      {option.description}
                    </p>
                  )}
                </div>
              ))}
            {(
              Object.entries(extraFlagsOptions) as [
                keyof typeof extraFlagsOptions,
                (typeof extraFlagsOptions)[keyof typeof extraFlagsOptions],
              ][]
            )
              .filter(([id]) => {
                return (
                  extFlags[id].supports.includes(flagsStore.flags) &&
                  srvType[flagsStore.serverType].extraFlags?.includes(id)
                );
              })
              .map(([id, option]) => (
                <Fragment key={id}>
                  <Toggle
                    id={id}
                    checked={flagsStore.extraFlags.includes(id)}
                    onClick$={(e, el) => {
                      if (el.checked) flagsStore.extraFlags.push(id);
                      else
                        flagsStore.extraFlags.splice(
                          flagsStore.extraFlags.indexOf(id),
                          1
                        );
                    }}
                  >
                    <option.icon />
                    {option.label}
                  </Toggle>
                  {option.description && (
                    <p class="text-lum-text-secondary text-sm">
                      {option.description}
                    </p>
                  )}
                </Fragment>
              ))}
          </div>
        </div>
      </div>

      <Output class="h-96 font-mono break-all" value={generatedScript}>
        <div
          q:slot="label"
          class="flex flex-wrap items-center justify-end gap-2"
        >
          <span class="text-lum-text-secondary text-sm">
            {t(
              'flags.script.description@@The resulting script that can be used to start your server. Place this file in the same location as {{fileName}}, then execute it!',
              { fileName: flagsStore.fileName }
            )}
          </span>
          {downloadInfo && (
            <button
              type="button"
              class="lum-btn lum-btn-p-1 lum-bg-blue/40 hover:lum-bg-blue text-sm whitespace-nowrap"
              title={`${t('flags.script.download@@Download')} ${downloadInfo.filename}`}
              onClick$={() => {
                downloadStartScript(
                  flagsStore.operatingSystem,
                  generatedScript
                );
              }}
            >
              <Download size={16} />
              {downloadInfo.filename}
            </button>
          )}
        </div>
      </Output>
    </section>
  );
});

export const head = generateHead({
  title: 'Minecraft Flags Generator - Birdflop',
  description:
    'A simple script generator to start your Minecraft servers with optimal flags. ' +
    defaultDescription,
});
