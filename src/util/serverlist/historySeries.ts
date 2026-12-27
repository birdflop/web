// Shape and math of a listing's player history. Free of database imports so the
// chart component can use it without pulling them into the browser bundle.

import type { ServerStatusHour } from '~/util/db';

export const HOUR_MS = 60 * 60 * 1000;
export const HISTORY_DAYS = 30;
// An uptime figure from a few polls would mostly be noise.
const MIN_TRACKED_HOURS = 24;

export const hourOf = (ms: number) => Math.floor(ms / HOUR_MS);

export interface ServerHistory {
  /** Start of the first hour in the arrays, epoch ms. */
  from: number;
  /** Average players per hour; 0 while offline, null when not polled. */
  avg: (number | null)[];
  /** Highest player count seen each hour; null when not polled. */
  peak: (number | null)[];
  /** Share of polls answered, 0-100; null until a day has been tracked. */
  uptimePct: number | null;
  /** Average players while online; null when never seen online. */
  avgPlayers: number | null;
  peakPlayers: number;
}

type HistoryRow = Omit<ServerStatusHour, 'serverId'>;

/** Turn hourly rows (oldest first) into a gap-aware series and its summary. */
export function summarizeHistory(
  rows: HistoryRow[],
  now = Date.now()
): ServerHistory | null {
  if (rows.length === 0) return null;
  const first = rows[0].hour;
  const length = hourOf(now) - first + 1;
  const avg: (number | null)[] = Array.from({ length }, () => null);
  const peak = [...avg];
  let checks = 0;
  let onlineChecks = 0;
  let playersSum = 0;
  let peakPlayers = 0;
  for (const row of rows) {
    const i = row.hour - first;
    avg[i] = row.onlineChecks
      ? Math.round((row.playersSum / row.onlineChecks) * 10) / 10
      : 0;
    peak[i] = row.playersPeak;
    checks += row.checks;
    onlineChecks += row.onlineChecks;
    playersSum += row.playersSum;
    peakPlayers = Math.max(peakPlayers, row.playersPeak);
  }
  return {
    from: first * HOUR_MS,
    avg,
    peak,
    uptimePct:
      rows.length >= MIN_TRACKED_HOURS ? (onlineChecks / checks) * 100 : null,
    avgPlayers: onlineChecks ? playersSum / onlineChecks : null,
    peakPlayers,
  };
}

export interface HistoryPoint {
  at: number;
  avg: number | null;
  peak: number | null;
}

/** The last `hours` of a history, merged into `stepHours`-wide points. */
export function historyPoints(
  history: Pick<ServerHistory, 'from' | 'avg' | 'peak'>,
  hours: number,
  stepHours: number
): HistoryPoint[] {
  const points: HistoryPoint[] = [];
  const start = Math.max(0, history.avg.length - hours);
  for (let i = start; i < history.avg.length; i += stepHours) {
    const end = Math.min(i + stepHours, history.avg.length);
    const known = (values: (number | null)[]) =>
      values.slice(i, end).filter((v): v is number => v !== null);
    const avg = known(history.avg);
    points.push({
      at: history.from + i * HOUR_MS,
      avg: avg.length
        ? Math.round((avg.reduce((a, b) => a + b, 0) / avg.length) * 10) / 10
        : null,
      peak: avg.length ? Math.max(...known(history.peak)) : null,
    });
  }
  return points;
}

/** Uptime for display; never rounds an imperfect record up to 100%. */
export function formatUptime(pct: number): string {
  return pct === 100 ? '100%' : `${(Math.floor(pct * 10) / 10).toFixed(1)}%`;
}
