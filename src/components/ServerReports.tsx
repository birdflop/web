import { $, component$, useSignal } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import {
  listServerReports,
  resolveServerReports,
} from '~/util/admin/serverReports';

type Report = Awaited<ReturnType<typeof listServerReports>>[number];

/** Several people often report the same listing, so they are handled at once. */
function byListing(reports: Report[]) {
  const listings = new Map<number, Report[]>();
  for (const report of reports) {
    const group = listings.get(report.server.id);
    if (group) group.push(report);
    else listings.set(report.server.id, [report]);
  }
  return [...listings.values()];
}

/** How many are shown before expanding. */
const SHOWN = 3;

export default component$<{ initial: Report[] }>(({ initial }) => {
  const reports = useSignal(initial);
  const expanded = useSignal(false);
  const shown = expanded.value ? reports.value : reports.value.slice(0, SHOWN);
  const message = useSignal('');
  const busy = useSignal(false);
  const refresh = $(async (serverId?: number, reportIds?: number[]) => {
    if (busy.value) return;
    busy.value = true;
    message.value = '';
    try {
      if (serverId && reportIds)
        await resolveServerReports(serverId, reportIds);
      reports.value = await listServerReports();
    } catch {
      message.value = 'Could not refresh reports. Reload to try again.';
    } finally {
      busy.value = false;
    }
  });

  return (
    <section class="lum-card mb-4 items-start gap-3">
      <h2 class="flex items-center gap-2 text-xl!">
        Server list reports
        <span class="plugin-chip text-sm">{reports.value.length}</span>
      </h2>
      <p role="status">{message.value}</p>
      {reports.value.length > 0 && (
        <p class="text-lum-text-secondary">
          Open a listing to edit or delete it. Resolving only closes its
          reports. The listing itself is not changed.
        </p>
      )}
      {byListing(shown).map((group) => {
        const { server } = group[0];
        const ids = group.map((report) => report.id);
        return (
          <div
            class="lum-card lum-bg-lum-input-bg/30 w-full gap-3"
            key={server.id}
          >
            <h3 class="font-bold">{server.name}</h3>
            {group.map((report) => (
              <div key={report.id}>
                <p>{report.reason}</p>
                {report.details && (
                  <p class="text-sm whitespace-pre-wrap">{report.details}</p>
                )}
                <p class="text-lum-text-secondary text-sm">
                  {report.reporter ?? 'Not logged in'},{' '}
                  {report.createdAt.toUTCString()}
                </p>
              </div>
            ))}
            <div class="flex flex-wrap gap-2">
              <Link href={`/serverlist/${server.slug}`} class="lum-btn">
                Open listing
              </Link>
              <button
                class="lum-btn lum-bg-blue disabled:opacity-50"
                disabled={busy.value}
                onClick$={() => refresh(server.id, ids)}
              >
                {ids.length === 1
                  ? 'Resolve report'
                  : `Resolve ${ids.length} reports`}
              </button>
            </div>
          </div>
        );
      })}
      {shown.length < reports.value.length && (
        <button class="lum-btn" onClick$={() => (expanded.value = true)}>
          Expand
        </button>
      )}
    </section>
  );
});
