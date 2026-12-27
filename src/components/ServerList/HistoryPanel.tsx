// Player history and uptime from Birdflop's own polls of the server. Unlike
// the ServersPulse panel nothing here is reported by the owner.
import { component$, useSignal, useVisibleTask$ } from '@qwik.dev/core';
import ChartLine from 'lucide-icons-qwik/icons/ChartLine';
import Gauge from 'lucide-icons-qwik/icons/Gauge';
import TrendingUp from 'lucide-icons-qwik/icons/TrendingUp';
import Users from 'lucide-icons-qwik/icons/Users';
import { loadChartTheme } from '~/util/serverlist/chartTheme';
import {
  formatUptime,
  HISTORY_DAYS,
  historyPoints,
  type ServerHistory,
} from '~/util/serverlist/historySeries';

const RANGES = [
  { label: '24h', hours: 24, step: 1 },
  { label: '7d', hours: 7 * 24, step: 2 },
  { label: '30d', hours: HISTORY_DAYS * 24, step: 6 },
];

export default component$<{ history: ServerHistory }>(({ history }) => {
  const rootRef = useSignal<HTMLDivElement>();
  const canvasRef = useSignal<HTMLCanvasElement>();
  // Longer ranges only appear once they show more than the one before.
  const ranges = RANGES.filter(
    (_, i) => i === 0 || history.avg.length > RANGES[i - 1].hours
  );
  const range = useSignal(Math.min(1, ranges.length - 1));
  const tracked = history.avg.length;
  const period =
    tracked >= 48
      ? `${Math.floor(tracked / 24)} days`
      : tracked > 1
        ? `${tracked} hours`
        : 'hour';

  // Client only: labels use the viewer's timezone and colors their theme.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async ({ track, cleanup }) => {
    const { hours, step } = RANGES[track(() => range.value)];
    let stale = false;
    const charts: { destroy(): void }[] = [];
    cleanup(() => {
      stale = true;
      charts.forEach((c) => c.destroy());
    });
    const { Chart, accent, withAlpha, tooltipStyle, xScale, yScale } =
      await loadChartTheme(rootRef.value ?? document.body);
    const canvas = canvasRef.value;
    if (stale || !canvas) return;

    const points = historyPoints(history, hours, step);
    const label = (at: number) =>
      new Date(at).toLocaleString(
        [],
        hours <= 24 ? { hour: 'numeric' } : { month: 'short', day: 'numeric' }
      );
    Chart.getChart(canvas)?.destroy();
    charts.push(
      new Chart(canvas, {
        type: 'line',
        data: {
          labels: points.map((p) => label(p.at)),
          datasets: [
            {
              data: points.map((p) => p.avg),
              borderColor: accent,
              backgroundColor: withAlpha(accent, 0.16),
              fill: true,
              borderWidth: 2,
              // A lone hour between gaps has no line to draw, so show a dot.
              pointRadius: (ctx) => {
                const i = ctx.dataIndex;
                return points[i - 1]?.avg == null && points[i + 1]?.avg == null
                  ? 2
                  : 0;
              },
              pointBackgroundColor: accent,
              pointHitRadius: 12,
              pointHoverRadius: 4,
              // Gaps where we have no polls — unknown is not zero.
              spanGaps: false,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          layout: { padding: { top: 4 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...tooltipStyle,
              callbacks: {
                title: ([item]) =>
                  new Date(points[item.dataIndex].at).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                  }),
                label: (ctx) => {
                  const { avg, peak } = points[ctx.dataIndex];
                  return `${avg?.toLocaleString()} average, ${peak?.toLocaleString()} peak`;
                },
              },
            },
          },
          scales: {
            x: xScale(6),
            y: yScale(Math.max(0, ...points.map((p) => p.avg ?? 0))),
          },
        },
      })
    );
  });

  return (
    <div ref={rootRef} class="lum-card gap-4">
      <div class="flex items-center justify-between gap-2">
        <h2 class="serverlist-panel-heading">
          <ChartLine size={20} /> Player history
        </h2>
        {ranges.length > 1 && (
          <div class="flex gap-1" role="group" aria-label="Chart range">
            {ranges.map((r, i) => (
              <button
                key={r.label}
                type="button"
                aria-pressed={range.value === i}
                onClick$={() => {
                  range.value = i;
                }}
                class={{
                  'serverlist-action-btn': true,
                  'lum-bg-transparent': range.value !== i,
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div class="grid grid-cols-3 gap-2">
        <div class="serverlist-stat-tile">
          <span class="serverlist-stat-label text-xs">
            <Gauge size={13} /> Uptime
          </span>
          <span class="text-lg leading-tight font-semibold">
            {history.uptimePct === null ? (
              <span class="text-lum-text-secondary text-sm">
                After 24h of data
              </span>
            ) : (
              formatUptime(history.uptimePct)
            )}
          </span>
        </div>
        <div class="serverlist-stat-tile">
          <span class="serverlist-stat-label text-xs">
            <Users size={13} /> Average
          </span>
          <span class="text-lg leading-tight font-semibold">
            {history.avgPlayers === null
              ? '-'
              : Math.round(history.avgPlayers).toLocaleString()}
          </span>
        </div>
        <div class="serverlist-stat-tile">
          <span class="serverlist-stat-label text-xs">
            <TrendingUp size={13} /> Peak
          </span>
          <span class="text-lg leading-tight font-semibold">
            {history.peakPlayers.toLocaleString()}
          </span>
        </div>
      </div>

      <div class="h-32">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Average players online over time"
        />
      </div>

      <p class="text-lum-text-secondary text-xs">
        Uptime, average and peak cover the last {period}. Measured by Birdflop
        every few minutes, not reported by the server owner. Gaps mean no data.
      </p>
    </div>
  );
});
