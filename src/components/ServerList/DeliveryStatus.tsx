// How vote rewards have been getting through, for whoever runs the listing.
import { component$ } from '@qwik.dev/core';
import AlertTriangle from 'lucide-icons-qwik/icons/AlertTriangle';
import History from 'lucide-icons-qwik/icons/History';
import { VOTIFIER_ERRORS } from '~/util/serverlist/constants';
import type { DeliverySummary } from '~/util/serverlist/delivery';

export default component$<{ delivery: DeliverySummary }>(({ delivery }) => {
  const { delivered, waiting, failed, failure } = delivery;
  if (delivered + waiting + failed === 0) return null;
  return (
    <div class="border-lum-input-bg/60 mt-2 flex flex-col gap-3 border-t pt-4">
      <h3 class="flex items-center gap-2 text-sm font-semibold">
        <History size={16} />
        Rewards in the last 7 days
      </h3>
      <div class="grid grid-cols-3 gap-2">
        {Object.entries({
          Delivered: delivered,
          Waiting: waiting,
          Failed: failed,
        }).map(([label, count]) => (
          <div key={label} class="serverlist-stat-tile">
            <span class="serverlist-stat-label text-xs">{label}</span>
            <span class="text-lg leading-tight font-semibold">
              {count.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      {failure && (
        <p class="flex items-start gap-2 text-sm text-yellow-400">
          <AlertTriangle size={16} class="mt-0.5 shrink-0" />
          {VOTIFIER_ERRORS[failure]}
        </p>
      )}
      <p class="text-lum-text-secondary text-xs">
        A reward that doesn't get through is retried for about a day. Fix the
        settings above and the waiting ones will arrive.
      </p>
    </div>
  );
});
