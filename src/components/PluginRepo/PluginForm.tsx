import {
  $,
  component$,
  noSerialize,
  useComputed$,
  useContext,
  useSignal,
  useStore,
  type NoSerialize,
} from '@qwik.dev/core';
import { useNavigate } from '@qwik.dev/router';
import { Label, SelectMenu, Toggle } from '@luminescent/ui-qwik';
import AlertCircle from 'lucide-icons-qwik/icons/AlertCircle';
import Check from 'lucide-icons-qwik/icons/Check';
import Circle from 'lucide-icons-qwik/icons/Circle';
import FileArchive from 'lucide-icons-qwik/icons/FileArchive';
import FileText from 'lucide-icons-qwik/icons/FileText';
import Info from 'lucide-icons-qwik/icons/Info';
import Link2 from 'lucide-icons-qwik/icons/Link2';
import Loader2 from 'lucide-icons-qwik/icons/Loader2';
import { Notification, NotificationContext } from '~/util/Notification';
import {
  addPluginVersion,
  publishPlugin,
  updatePlugin,
} from '~/util/pluginRepo/actions';
import { formatSize, slugify } from '~/util/pluginRepo/query';
import type { JarInfo } from '~/util/pluginRepo/readJar';
import {
  CATEGORIES,
  GAME_VERSIONS,
  LICENSES,
  LIMITS,
  PLATFORMS,
  type Category,
  type Channel,
  type License,
  type Platform,
  type PluginDetails,
  type RepoPlugin,
  type VersionDetails,
} from '~/util/pluginRepo/types';
import { webLink } from '~/util/pluginRepo/validate';
import Markdown from './Markdown';
import RepoPluginCard from './RepoPluginCard';

function toggled<T>(values: T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((v) => v !== value)
    : [...values, value];
}

/** Sends a jar to storage and returns its file ID. */
async function uploadJar(file: File, sha512: string): Promise<string> {
  const response = await fetch('/plugins/upload/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-SHA512': sha512,
    },
    body: file,
  });
  const result = (await response.json().catch(() => null)) as {
    fileId?: string;
    error?: string;
  } | null;
  if (!response.ok || !result?.fileId)
    throw new Error(result?.error ?? 'The upload failed. Please try again.');
  return result.fileId;
}

interface PluginFormProps {
  /** Publish a plugin, edit what its page says, or add a version to it. */
  mode: 'create' | 'edit' | 'version';
  /** The plugin to change, unless it's a new one. */
  plugin?: RepoPlugin;
  /** Slugs a new plugin can't have. */
  takenSlugs?: string[];
}

export default component$<PluginFormProps>(
  ({ mode, plugin, takenSlugs = [] }) => {
    const notifications = useContext(NotificationContext);
    const nav = useNavigate();
    const jar = useSignal<JarInfo>();
    const file = useSignal<NoSerialize<File>>();
    const jarError = useSignal('');
    const reading = useSignal(false);
    const dragging = useSignal(false);
    const previewBody = useSignal(false);
    const saving = useSignal(false);
    const latest = plugin?.versions[0];
    // Kept, because reading a prop on the first click can throw while the page
    // is still loading its data.
    const pluginId = useSignal(plugin?.id ?? 0);
    const form = useStore<
      PluginDetails & Omit<VersionDetails, 'fileName' | 'requires' | 'optional'>
    >({
      name: plugin?.name ?? '',
      summary: plugin?.summary ?? '',
      body: plugin?.body ?? '',
      license: plugin?.license ?? '',
      categories: plugin?.categories ?? [],
      links: {
        source: '',
        issues: '',
        wiki: '',
        discord: '',
        ...plugin?.links,
      },
      number: '',
      channel: 'release',
      changes: '',
      // A new version usually runs on the same things as the one before.
      platforms: latest?.platforms ?? [],
      gameVersions: latest?.gameVersions ?? [],
      forwardCompatible: false,
    });
    const editsDetails = mode !== 'version';
    const hasJar = mode !== 'edit';

    const slug = useComputed$(() => plugin?.slug ?? slugify(form.name));
    const slugTaken = useComputed$(() => takenSlugs.includes(slug.value));

    const checks = useComputed$((): [string, boolean][] => [
      ...(mode !== 'edit'
        ? ([
            ['Plugin file', !!jar.value],
            [
              'Version and compatibility',
              !!form.number.trim() &&
                form.platforms.length > 0 &&
                form.gameVersions.length > 0,
            ],
          ] as [string, boolean][])
        : []),
      ...(mode !== 'version'
        ? ([
            [
              mode === 'create' ? "Name that isn't taken" : 'Name',
              !!form.name.trim() && !!slug.value && !slugTaken.value,
            ],
            [
              `Summary of at least ${LIMITS.minSummary} characters`,
              form.summary.trim().length >= LIMITS.minSummary,
            ],
            ['Category', form.categories.length > 0],
            ['License', !!form.license],
            [
              `Description of at least ${LIMITS.minBody} characters`,
              form.body.trim().length >= LIMITS.minBody,
            ],
          ] as [string, boolean][])
        : []),
    ]);
    const ready = checks.value.every(([, done]) => done);

    const draft = useComputed$((): RepoPlugin => ({
      id: 0,
      slug: slug.value,
      name: form.name.trim() || 'Your plugin',
      author: plugin?.author ?? 'you',
      summary: form.summary.trim() || 'Your summary shows up here.',
      body: '',
      categories: form.categories,
      license: form.license || 'All Rights Reserved',
      downloads: 0,
      created: '',
      updated: '',
      links: {},
      versions: plugin?.versions ?? [
        {
          id: 0,
          number: form.number,
          channel: form.channel,
          published: '',
          gameVersions: form.gameVersions,
          forwardCompatible: form.forwardCompatible,
          platforms: form.platforms,
          downloads: 0,
          size: 0,
          sha512: '',
          fileName: '',
          changes: [],
          requires: [],
          optional: [],
        },
      ],
    }));

    const pickJar = $(async (picked?: File) => {
      if (!picked) return;
      jarError.value = '';
      if (picked.size > LIMITS.jarBytes) {
        jarError.value = `Jars can be up to ${formatSize(LIMITS.jarBytes)}.`;
        return;
      }
      jar.value = undefined;
      reading.value = true;
      try {
        const { readJar } = await import('~/util/pluginRepo/readJar');
        const info = await readJar(picked);
        jar.value = info;
        file.value = noSerialize(picked);
        // Fill in what the jar says, without replacing what's been typed.
        form.name ||= info.name ?? '';
        form.summary ||= info.description ?? '';
        form.number = info.version ?? form.number;
        form.platforms = info.platforms;
        // "1.19" covers every 1.19 release.
        const oldest = GAME_VERSIONS.map(
          (v) => v === info.apiVersion || v.startsWith(`${info.apiVersion}.`)
        ).lastIndexOf(true);
        if (oldest >= 0 && !form.gameVersions.length)
          form.gameVersions = GAME_VERSIONS.slice(0, oldest + 1);
      } catch (err) {
        jarError.value =
          err instanceof Error ? err.message : "The file can't be read.";
      } finally {
        reading.value = false;
      }
    });

    const save = $(async () => {
      saving.value = true;
      try {
        const details: PluginDetails = {
          name: form.name,
          summary: form.summary,
          body: form.body,
          license: form.license,
          categories: form.categories,
          links: { ...form.links },
        };
        let result;
        if (mode === 'edit') {
          result = await updatePlugin(pluginId.value, details);
        } else {
          if (!file.value || !jar.value)
            throw new Error('Choose the jar again.');
          const version: VersionDetails = {
            number: form.number,
            channel: form.channel,
            gameVersions: form.gameVersions,
            forwardCompatible: form.forwardCompatible,
            platforms: form.platforms,
            changes: form.changes,
            fileName: jar.value.fileName,
            requires: jar.value.requires,
            optional: jar.value.optional,
          };
          const fileId = await uploadJar(file.value, jar.value.sha512);
          result =
            mode === 'create'
              ? await publishPlugin(details, version, fileId)
              : await addPluginVersion(pluginId.value, version, fileId);
        }
        if (!result.success) throw new Error(result.error);
        await nav(`/plugins/${result.slug}/`);
      } catch (err) {
        notifications.push(
          new Notification()
            .setTitle('Could not save')
            .setDescription(
              err instanceof Error ? err.message : 'Please try again.'
            )
            .setBgColor('lum-grad-bg-red/50')
            .setPersist(true)
            .toJSON()
        );
      } finally {
        saving.value = false;
      }
    });

    return (
      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div class="flex min-w-0 flex-col gap-4">
          {hasJar && (
            <>
              <label
                class={{
                  'lum-card focus-within:outline-lum-accent border-lum-border/30! cursor-pointer items-center gap-2 border-2! border-dashed! p-8 text-center transition-colors focus-within:outline-2': true,
                  'lum-bg-lum-accent/20': dragging.value,
                }}
                preventdefault:dragover
                preventdefault:drop
                onDragOver$={() => (dragging.value = true)}
                onDragLeave$={() => (dragging.value = false)}
                onDrop$={(e) => {
                  dragging.value = false;
                  return pickJar(e.dataTransfer?.files[0]);
                }}
              >
                {reading.value ? (
                  <Loader2 size={36} class="animate-spin" />
                ) : (
                  <FileArchive size={36} class="text-lum-text-secondary" />
                )}
                {jar.value ? (
                  <>
                    <span class="font-semibold">{jar.value.fileName}</span>
                    <span class="text-lum-text-secondary text-xs">
                      {formatSize(jar.value.size)}, SHA-512{' '}
                      <span class="font-mono">
                        {jar.value.sha512.slice(0, 16)}
                      </span>
                    </span>
                  </>
                ) : (
                  <span class="font-semibold">
                    Drop your jar here, or browse
                  </span>
                )}
                <input
                  type="file"
                  accept=".jar"
                  class="sr-only"
                  onChange$={async (e, el) => {
                    await pickJar(el.files?.[0]);
                    // So picking the same file again still counts as a change.
                    el.value = '';
                  }}
                />
              </label>
              {jarError.value && (
                <p
                  role="alert"
                  class="lum-card lum-bg-red/20 flex-row items-center gap-2"
                >
                  <AlertCircle size={20} class="shrink-0 text-red-400" />
                  {jarError.value}
                </p>
              )}
            </>
          )}
          {editsDetails && (
            <div class="lum-card gap-3">
              <h2 class="serverlist-panel-heading">
                <Info size={20} />
                Basics
              </h2>
              <Label for="plugin-name" label="Name">
                <input
                  id="plugin-name"
                  class="lum-input"
                  maxLength={LIMITS.name}
                  value={form.name}
                  onInput$={(e, el) => (form.name = el.value)}
                />
              </Label>
              {mode === 'create' && slug.value && (
                <p
                  class={{
                    '-mt-2 text-xs': true,
                    'text-lum-text-secondary': !slugTaken.value,
                    'text-red-400': slugTaken.value,
                  }}
                >
                  birdflop.com/plugins/{slug.value}
                  {slugTaken.value && ' is taken'}
                </p>
              )}
              <Label for="plugin-summary" label="Summary">
                <input
                  id="plugin-summary"
                  class="lum-input"
                  maxLength={LIMITS.summary}
                  value={form.summary}
                  onInput$={(e, el) => (form.summary = el.value)}
                />
              </Label>
              <div role="group" aria-label="Categories">
                <p class="mb-1.5">Categories (up to {LIMITS.categories})</p>
                <div class="flex flex-wrap gap-1.5">
                  {(Object.entries(CATEGORIES) as [Category, string][]).map(
                    ([value, name]) => {
                      const on = form.categories.includes(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          class="plugin-filter-chip disabled:cursor-not-allowed disabled:opacity-50"
                          aria-pressed={on}
                          disabled={
                            !on && form.categories.length >= LIMITS.categories
                          }
                          onClick$={() =>
                            (form.categories = toggled(form.categories, value))
                          }
                        >
                          {name}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
              <Label for="plugin-license" label="License">
                <SelectMenu
                  id="plugin-license"
                  class="w-full"
                  value={form.license}
                  onChange$={(e, el) => (form.license = el.value as License)}
                  values={[
                    { name: 'Choose a license', value: '' },
                    ...LICENSES.map((l) => ({ name: l, value: l })),
                  ]}
                />
              </Label>
            </div>
          )}
          {hasJar && (
            <div class="lum-card gap-3">
              <h2 class="serverlist-panel-heading">
                <FileArchive size={20} />
                {mode === 'version' ? 'New version' : 'First version'}
              </h2>
              <div class="grid gap-3 sm:grid-cols-2">
                <Label for="plugin-version" label="Version number">
                  <input
                    id="plugin-version"
                    class="lum-input"
                    maxLength={LIMITS.versionNumber}
                    placeholder="1.0.0"
                    value={form.number}
                    onInput$={(e, el) => (form.number = el.value)}
                  />
                </Label>
                <Label for="plugin-channel" label="Channel">
                  <SelectMenu
                    id="plugin-channel"
                    class="w-full"
                    value={form.channel}
                    onChange$={(e, el) => (form.channel = el.value as Channel)}
                    values={[
                      { name: 'Release', value: 'release' },
                      { name: 'Beta', value: 'beta' },
                      { name: 'Alpha', value: 'alpha' },
                    ]}
                  />
                </Label>
              </div>
              <div role="group" aria-label="Platforms">
                <p class="mb-1.5">Platforms</p>
                <div class="flex flex-wrap gap-1.5">
                  {(Object.entries(PLATFORMS) as [Platform, string][]).map(
                    ([value, name]) => (
                      <button
                        key={value}
                        type="button"
                        class="plugin-filter-chip"
                        aria-pressed={form.platforms.includes(value)}
                        onClick$={() =>
                          (form.platforms = toggled(form.platforms, value))
                        }
                      >
                        {name}
                      </button>
                    )
                  )}
                </div>
              </div>
              <div role="group" aria-label="Game versions">
                <p class="mb-1.5">Game versions</p>
                <div class="flex flex-wrap gap-1.5">
                  {GAME_VERSIONS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      class="plugin-filter-chip font-mono"
                      aria-pressed={form.gameVersions.includes(value)}
                      onClick$={() =>
                        (form.gameVersions = toggled(form.gameVersions, value))
                      }
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <Toggle
                id="plugin-forward-compatible"
                checked={form.forwardCompatible}
                onChange$={(e, el) => (form.forwardCompatible = el.checked)}
              >
                Forward compatible
              </Toggle>
              <Label for="plugin-changes" label="Changelog">
                <textarea
                  id="plugin-changes"
                  class="lum-input min-h-20 w-full"
                  maxLength={LIMITS.changes}
                  placeholder="One change per line"
                  value={form.changes}
                  onInput$={(e, el) => (form.changes = el.value)}
                />
              </Label>
            </div>
          )}
          {editsDetails && (
            <>
              <div class="lum-card gap-3">
                <div class="flex items-center justify-between">
                  <h2 class="serverlist-panel-heading">
                    <FileText size={20} />
                    Description
                  </h2>
                  <button
                    type="button"
                    class="lum-btn lum-btn-p-1 text-sm"
                    onClick$={() => (previewBody.value = !previewBody.value)}
                  >
                    {previewBody.value ? 'Edit' : 'Preview'}
                  </button>
                </div>
                {previewBody.value ? (
                  <div class="min-h-64">
                    <Markdown source={form.body} />
                  </div>
                ) : (
                  <textarea
                    aria-label="Description"
                    class="lum-input min-h-64 w-full font-mono text-sm"
                    maxLength={LIMITS.body}
                    placeholder="Markdown: ## heading, **bold**, - list, `code`"
                    value={form.body}
                    onInput$={(e, el) => (form.body = el.value)}
                  />
                )}
              </div>

              <div class="lum-card gap-3">
                <h2 class="serverlist-panel-heading">
                  <Link2 size={20} />
                  Links
                </h2>
                {(
                  [
                    ['source', 'Source code'],
                    ['issues', 'Issue tracker'],
                    ['wiki', 'Wiki'],
                    ['discord', 'Discord invite'],
                  ] as const
                ).map(([key, label]) => (
                  <Label key={key} for={`plugin-${key}`} label={label}>
                    <input
                      id={`plugin-${key}`}
                      type="url"
                      class="lum-input"
                      placeholder="https://"
                      value={form.links[key]}
                      onChange$={(e, el) => {
                        // Anything else, like javascript:, must not become a link.
                        form.links[key] = webLink(el.value) ?? '';
                        el.value = form.links[key];
                      }}
                    />
                  </Label>
                ))}
              </div>
            </>
          )}
        </div>

        <aside class="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
          {editsDetails && <RepoPluginCard plugin={draft.value} preview />}
          <div class="lum-card gap-2 text-sm">
            <ul class="flex flex-col gap-2">
              {checks.value.map(([name, done]) => (
                <li
                  key={name}
                  class={{
                    'flex items-center gap-2': true,
                    'text-lum-text-secondary': !done,
                  }}
                >
                  {done ? (
                    <Check size={16} class="text-green-500" />
                  ) : (
                    <Circle size={16} class="opacity-50" />
                  )}
                  {name}
                  <span class="sr-only">{done ? '(done)' : '(missing)'}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              class="lum-btn lum-bg-blue hover:lum-bg-blue/80 mt-2 justify-center"
              disabled={!ready || saving.value}
              onClick$={save}
            >
              {saving.value && <Loader2 size={18} class="animate-spin" />}
              {mode === 'edit'
                ? 'Save changes'
                : mode === 'create'
                  ? 'Publish plugin'
                  : 'Publish version'}
            </button>
          </div>
        </aside>
      </div>
    );
  }
);
