import { component$, type QRL } from '@qwik.dev/core';
import { Toggle } from '@luminescent/ui-qwik';
import type { PluginQuery } from '~/util/pluginRepo/query';
import { CATEGORIES, GAME_VERSIONS, PLATFORMS } from '~/util/pluginRepo/types';

export default component$<{
  query: PluginQuery;
  updateURL: QRL<(updates: Record<string, string | number | boolean>) => void>;
}>(({ query, updateURL }) => {
  const groups = [
    {
      param: 'version',
      label: 'Game version',
      options: Object.fromEntries(GAME_VERSIONS.map((v) => [v, v])),
      selected: query.versions as string[],
    },
    {
      param: 'platform',
      label: 'Platform',
      options: PLATFORMS as Record<string, string>,
      selected: query.platforms as string[],
    },
    {
      param: 'category',
      label: 'Category',
      options: CATEGORIES as Record<string, string>,
      selected: query.categories as string[],
    },
  ];

  return (
    <div class="lum-card gap-5">
      {groups.map(({ param, label, options, selected }) => (
        <div key={param} role="group" aria-label={label}>
          <h2 class="plugin-filter-heading">{label}</h2>
          <div class="flex flex-wrap gap-1.5">
            {Object.entries(options).map(([value, name]) => {
              const on = selected.includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  class="plugin-filter-chip"
                  aria-pressed={on}
                  onClick$={() =>
                    updateURL({
                      [param]: (on
                        ? selected.filter((v) => v !== value)
                        : [...selected, value]
                      ).join(','),
                    })
                  }
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Toggle
        id="open-source"
        checked={query.openSource}
        onChange$={(e, el) => updateURL({ openSource: el.checked })}
      >
        <span class="text-sm">Open source only</span>
      </Toggle>
    </div>
  );
});
