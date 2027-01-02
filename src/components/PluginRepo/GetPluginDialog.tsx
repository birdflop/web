import {
  component$,
  useComputed$,
  useStore,
  type Signal,
} from '@qwik.dev/core';
import { Label, SelectMenu } from '@luminescent/ui-qwik';
import Download from 'lucide-icons-qwik/icons/Download';
import X from 'lucide-icons-qwik/icons/X';
import {
  downloadGameVersions,
  formatSize,
  isExpected,
  pickVersion,
  pluginGameVersions,
  pluginPlatforms,
} from '~/util/pluginRepo/query';
import {
  PLATFORMS,
  type GameVersion,
  type Platform,
  type RepoPlugin,
} from '~/util/pluginRepo/types';
import ChannelBadge from './ChannelBadge';

/** Picks the right build for a server and downloads it. */
export default component$<{
  plugin: RepoPlugin;
  dialogRef: Signal<HTMLDialogElement | undefined>;
}>(({ plugin, dialogRef }) => {
  const platforms = pluginPlatforms(plugin);
  const gameVersions = downloadGameVersions(plugin);
  const choice = useStore<{ platform: Platform; gameVersion: GameVersion }>({
    platform: platforms[0],
    gameVersion: pluginGameVersions(plugin)[0],
  });

  const version = useComputed$(() =>
    pickVersion(plugin, choice.platform, choice.gameVersion)
  );

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Download ${plugin.name}`}
      class="plugin-dialog"
      onClick$={(e) => {
        if (e.target === dialogRef.value) dialogRef.value?.close();
      }}
    >
      <div class="flex flex-col gap-4">
        <div class="border-lum-border/10 flex items-center justify-between border-b pb-3">
          <h2 class="text-xl font-bold">Download {plugin.name}</h2>
          <button
            type="button"
            aria-label="Close"
            class="lum-btn lum-bg-transparent hover:lum-bg-lum-input-bg/40 rounded-lum-1 p-1"
            onClick$={() => dialogRef.value?.close()}
          >
            <X size={18} />
          </button>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <Label
            for="get-version"
            label="Game version"
            class="flex-col items-start gap-1"
          >
            <SelectMenu
              id="get-version"
              class="rounded-lum-1 w-full"
              panelProps={{ class: 'max-h-60 overflow-y-auto' }}
              value={choice.gameVersion}
              onChange$={(e, el) =>
                (choice.gameVersion = el.value as GameVersion)
              }
              values={gameVersions.map((v) => ({ name: v, value: v }))}
            />
          </Label>
          <Label
            for="get-platform"
            label="Platform"
            class="flex-col items-start gap-1"
          >
            <SelectMenu
              id="get-platform"
              class="rounded-lum-1 w-full"
              value={choice.platform}
              onChange$={(e, el) => (choice.platform = el.value as Platform)}
              values={platforms.map((p) => ({
                name: PLATFORMS[p],
                value: p,
              }))}
            />
          </Label>
        </div>
        {version.value ? (
          <div class="lum-bg-lum-input-bg/30 rounded-lum-1 flex flex-wrap items-center gap-3 p-3">
            <ChannelBadge channel={version.value.channel} />
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold">{version.value.fileName}</p>
              <p class="text-lum-text-secondary text-xs">
                {formatSize(version.value.size)}
                {isExpected(version.value, choice.gameVersion) &&
                  ' · Expected to work'}
              </p>
            </div>
            <a
              href={`/plugins/${plugin.slug}/download/${version.value.id}/`}
              download={version.value.fileName}
              class="lum-btn lum-bg-blue hover:lum-bg-blue/80 rounded-lum-1"
            >
              <Download size={18} />
              Download
            </a>
          </div>
        ) : (
          <p class="lum-bg-red/20 rounded-lum-1 p-3 text-sm">
            {plugin.name} has no {PLATFORMS[choice.platform]} build for{' '}
            {choice.gameVersion}.
          </p>
        )}

        {!!version.value?.requires.length && (
          <p class="text-sm">Also needs {version.value.requires.join(', ')}.</p>
        )}
      </div>
    </dialog>
  );
});
