import { isReportId, type Report } from '@birdflop/analyze';

// Existing shared links carry only the ID. Keep the historical convention for
// those URLs and include a source when it would otherwise choose incorrectly.
function legacyKind(id: string) {
  return id.length < 30 ? 'spark' : 'timings';
}

export function reportPath({ id, kind }: Report) {
  const source = kind === legacyKind(id) ? '' : `?type=${kind}`;
  return `/resources/analyze/${id}${source}`;
}

export function reportFromRoute(
  id: string,
  type: string | null
): Report | undefined {
  if (!isReportId(id)) return;
  const kind = type ?? legacyKind(id);
  if (kind === 'spark' || kind === 'timings') return { kind, id };
}
