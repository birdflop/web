import { component$ } from '@qwik.dev/core';
import { routeLoader$ } from '@qwik.dev/router';

import Analyze from '~/components/analyze/Analyze';
import { reportFromRoute } from '~/util/analysisLinks';
import { analyzeProfile, analyzeTimings, collector } from '@birdflop/analyze';
import { defaultDescription, generateHead } from '~/root';

export const useResults = routeLoader$(async ({ params, url, platform }) => {
  const report = reportFromRoute(params.id, url.searchParams.get('type'));
  if (!report) {
    return [
      {
        name: 'Invalid report',
        value: 'Check the Spark or Paper Timings link.',
      },
    ];
  }
  const results = await (report.kind === 'spark'
    ? analyzeProfile(report.id)
    : analyzeTimings(report.id));

  // An unavailable collector should not delay the analysis page.
  const submission = collector(
    report.id,
    'https://api.profiler.birdflop.com',
    report.kind
  ).catch(() => {});
  platform?.ctx?.waitUntil?.(submission);
  return results;
});

export default component$(() => {
  const results = useResults();

  return (
    <Analyze>
      <div class="my-12 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {results.value.map((field, i) => {
          return (
            <div class="lum-card min-w-0 wrap-anywhere" key={`field${i}`}>
              <p class="text-xl font-bold wrap-break-word">
                {field.name.replace(/\./g, '\n> ')}
              </p>
              <p class="lum-text-secondary whitespace-pre-line">
                {field.value}
              </p>
              {field.buttons?.map((button, i2) => {
                return (
                  <a class="lum-btn" key={`button${i2}-${i}`} href={button.url}>
                    {button.text}
                  </a>
                );
              })}
            </div>
          );
        })}
      </div>
      <p class="text-lum-text-secondary">
        Have another Spark profile or Timings report to analyze?
      </p>
    </Analyze>
  );
});

export const head = generateHead({
  title: 'Analysis Results - Birdflop',
  description: defaultDescription,
});
