// Matching for the list's version filter. Owners type versions freely and
// proxies report strings like "Velocity 1.7.2-26.3", so compare numbers
// instead of text: a "1.8 - 1.21" listing supports 1.20 without naming it.

type Version = [major: number, minor: number, patch: number | null];

const VERSION_RE = /(\d{1,3})\.(\d{1,3})(?:\.(\d{1,3}))?/;

function parse(text: string | null | undefined): Version | null {
  const m = VERSION_RE.exec(text ?? '');
  return m ? [Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : null] : null;
}

// Without a patch number a version covers all of its patches.
const key = ([major, minor, patch]: Version, end: 0 | 999) =>
  (major * 1000 + minor) * 1000 + (patch ?? end);
const lowest = (v: Version) => key(v, 0);
const highest = (v: Version) => key(v, 999);

export interface VersionInfo {
  minVersion: string | null;
  maxVersion: string | null;
  /** Version string from the last status poll. */
  statusVersion: string | null;
}

/** Whether a listing supports the version typed into the filter. */
export function supportsVersion(filter: string, info: VersionInfo): boolean {
  // Partial input ("1.") or plain words ("Paper") can only match as text.
  const wanted = /^\d{1,3}\.\d{1,3}(\.\d{1,3})?$/.test(filter)
    ? parse(filter)
    : null;
  if (!wanted) {
    const needle = filter.toLowerCase();
    return [info.minVersion, info.maxVersion, info.statusVersion].some((v) =>
      v?.toLowerCase().includes(needle)
    );
  }

  // The owner's range wins; the polled string is only used without one.
  const min = parse(info.minVersion);
  const max = parse(info.maxVersion);
  let from = min ? lowest(min) : 0;
  let to = max ? highest(max) : Infinity;
  if (!min && !max) {
    const reported = (
      info.statusVersion?.match(new RegExp(VERSION_RE, 'g')) ?? []
    )
      .map(parse)
      .filter((v): v is Version => v !== null);
    if (reported.length === 0) return false;
    from = Math.min(...reported.map(lowest));
    to = Math.max(...reported.map(highest));
  }
  return lowest(wanted) <= to && highest(wanted) >= from;
}
