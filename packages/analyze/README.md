# @birdflop/analyze

Automatic Spark Profile and Paper Timings analyzer for Minecraft servers, developed by [Birdflop](https://birdflop.com).

## Installation

```bash
npm install @birdflop/analyze
```

## Usage

```ts
import { analyzeProfile, analyzeTimings, collector } from '@birdflop/analyze';

// Analyze a Spark profile ID
const fields = await analyzeProfile('abc1234567');

// Analyze a Paper Timings report ID
const fields = await analyzeTimings('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');

// Optionally report the analyzed ID to your own collector endpoint
await collector(id, 'https://api.profiler.birdflop.com', 'spark');
```

When accepting pasted links, use the source from the URL to choose the analyzer. `parseReportLink` removes viewer preferences and fragments, recognizes the legacy `timin.gs/d=` form, and returns `'spigot'` for unsupported Spigot links or `undefined` for unrecognized input.

```ts
import { parseReportLink, analyzeProfile, analyzeTimings } from '@birdflop/analyze';

const report = parseReportLink('https://spark.lucko.me/abc1234567?view=all');
if (report && report !== 'spigot') {
  const fields = await (report.kind === 'spark'
    ? analyzeProfile(report.id)
    : analyzeTimings(report.id));
}
```

The analyzers check each available configuration independently. An unavailable release service skips version advice. An unreadable report returns a processing error in the same format as other results. The optional collector runs only when called by the consumer.

Each analyzer returns an array of `Field` objects:

```ts
interface Field {
  name: string;
  value: string;
  buttons?: { text: string; url: string }[];
  inline?: boolean;
}
```

## License

AGPL-3.0-or-later
