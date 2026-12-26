export interface ParsedServerAddress {
  host: string;
  port: number | null;
}

function validPort(value: number | null | undefined): number | null {
  if (
    value !== null &&
    value !== undefined &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 65535
  ) {
    return value;
  }
  return null;
}

/**
 * Parses a pasted Minecraft server address (including optional `minecraft://`
 * or `http(s)://` scheme, trailing path, `host:port`, or bracketed IPv6
 * `[::1]:25565`) into a clean host and optional port.
 *
 * When a valid `explicitPort` is already provided, it takes precedence over an
 * inline port in `input`.
 */
export function parseServerAddress(
  input: string,
  explicitPort?: number | null
): ParsedServerAddress {
  const overridePort = validPort(explicitPort);
  let raw = input.trim();
  if (!raw) return { host: '', port: overridePort };

  // Strip optional scheme and any trailing path/query/fragment.
  raw = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  raw = raw.split(/[/?#]/)[0].trim();
  if (!raw) return { host: '', port: overridePort };

  // Bracketed IPv6: [::1]:25565 or [::1]
  if (raw.startsWith('[')) {
    const closeBracket = raw.indexOf(']');
    if (closeBracket !== -1) {
      const host = raw.slice(1, closeBracket).trim();
      const rest = raw.slice(closeBracket + 1);
      let parsedPort: number | null = null;
      if (rest.startsWith(':')) {
        const portText = rest.slice(1).trim();
        if (/^\d+$/.test(portText)) {
          parsedPort = validPort(parseInt(portText, 10));
        }
      }
      return { host, port: overridePort ?? parsedPort };
    }
  }

  // Single-colon host:port (avoid splitting bare IPv6 addresses with multiple colons).
  const firstColon = raw.indexOf(':');
  if (firstColon !== -1 && firstColon === raw.lastIndexOf(':')) {
    const hostPart = raw.slice(0, firstColon).trim();
    const portText = raw.slice(firstColon + 1).trim();
    if (/^\d+$/.test(portText)) {
      const parsedPort = validPort(parseInt(portText, 10));
      if (parsedPort !== null) {
        return { host: hostPart, port: overridePort ?? parsedPort };
      }
    }
  }

  return { host: raw, port: overridePort };
}
