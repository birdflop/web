export type Report = { kind: 'spark' | 'timings'; id: string };

export function isReportId(id: string) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id);
}

/** Parse the link once. The host selects the analyzer, and only the report ID
 * belongs in requests to the analysis library or collector. */
export function parseReportLink(input: string): Report | 'spigot' | undefined {
  const token = input.trim().replace(/^[<(]+|[>)\].,;!]+$/g, '');
  if (!/^https:\/\//i.test(token) || /\s/.test(token)) return;

  let url: URL;
  try {
    url = new URL(token);
  } catch {
    return;
  }
  if (url.username || url.password || url.port) return;
  const path = url.pathname.replace(/\/$/, '');
  switch (url.hostname) {
    case 'spark.lucko.me': {
      const id = path.slice(1);
      if (!isReportId(id) || /^(?:docs|downloads?)$/i.test(id)) return;
      return { kind: 'spark', id };
    }
    case 'timings.aikar.co':
    case 'timin.gs': {
      const id = path.startsWith('/d=')
        ? path.slice(3)
        : path === '' || path === '/data.php'
          ? url.searchParams.get('id')
          : null;
      if (!id || !isReportId(id)) return;
      return { kind: 'timings', id };
    }
    case 'spigotmc.org':
    case 'www.spigotmc.org':
      if (path === '/go/timings' && url.searchParams.has('url'))
        return 'spigot';
  }
}
