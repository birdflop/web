import { describe, expect, it } from 'vite-plus/test';
import { parseReportLink } from '@birdflop/analyze';
import { reportFromRoute, reportPath } from '../analysisLinks';

describe('analysis links', () => {
  const id = 'abc1234567';
  const longId = '1234567890abcdef'.repeat(2);
  it.each([
    [` <https://spark.lucko.me/${id}?view=expanded#usage> `, 'spark', id],
    [`https://timin.gs/d=${longId}#plugins`, 'timings', longId],
    [`https://timings.aikar.co/?raw=1&id=${longId}`, 'timings', longId],
    [`https://timings.aikar.co/data.php?id=${longId}`, 'timings', longId],
    [`https://timings.aikar.co/?id=${id}`, 'timings', id],
    [`https://spark.lucko.me/${longId}`, 'spark', longId],
  ] as const)('round trips %s', (input, kind, id) => {
    const report = parseReportLink(input);
    expect(report).toEqual({ kind, id });
    if (!report || report === 'spigot') throw new Error('Missing report');
    const url = new URL(reportPath(report), 'https://example.org');
    expect(url.pathname).toBe(`/resources/analyze/${id}`);
    expect(url.hash).toBe('');
    expect(reportFromRoute(id, url.searchParams.get('type'))).toEqual(report);
  });

  it('keeps existing shared links and isolates invalid sources', () => {
    expect(reportFromRoute(id, null)).toEqual({ kind: 'spark', id });
    expect(reportFromRoute(longId, null)).toEqual({
      kind: 'timings',
      id: longId,
    });
    expect(reportPath({ kind: 'spark', id })).toBe(`/resources/analyze/${id}`);
    expect(reportFromRoute('bad/path', 'spark')).toBeUndefined();
    expect(reportFromRoute(id, 'unsupported')).toBeUndefined();
    expect(parseReportLink('https://www.spigotmc.org/go/timings?url=xyz')).toBe(
      'spigot'
    );
    for (const invalid of [
      '',
      'plain text',
      'https://timings.aikar.co/?id=',
      'https://spark.lucko.me/docs',
      'https://spark.lucko.me.example.org/x',
      'https://timin.example.org/?id=123',
    ])
      expect(parseReportLink(invalid)).toBeUndefined();
  });
});
