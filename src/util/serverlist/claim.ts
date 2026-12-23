// Proving that someone runs an unclaimed listing's server.
//
// The code is derived from a server secret, the listing and the account, so
// nothing is stored and one account's code is no use to another.

import { dohTxt, isIpLiteral } from './birdflop';
import { pingStatus } from './status';
import type { Server } from '~/util/db';

type ClaimTarget = Pick<
  Server,
  'edition' | 'javaHost' | 'javaPort' | 'bedrockHost' | 'bedrockPort'
>;

export async function claimCode(
  secret: string,
  serverId: number,
  userId: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`serverlist-claim:${serverId}:${userId}`)
  );
  // 64 bits: short enough for a MOTD, far too long to guess.
  const hex = Array.from(new Uint8Array(mac).slice(0, 8), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
  return `birdflop-${hex}`;
}

/** The one address a claim is checked against: Java when the listing has it. */
function claimAddress(server: ClaimTarget) {
  if (server.edition !== 'bedrock' && server.javaHost)
    return {
      edition: 'java' as const,
      host: server.javaHost,
      port: server.javaPort,
    };
  if (server.edition !== 'java' && server.bedrockHost)
    return {
      edition: 'bedrock' as const,
      host: server.bedrockHost,
      port: server.bedrockPort,
    };
  return null;
}

/** Name of the TXT record that proves a claim; null for a bare IP address. */
export function claimDnsName(server: ClaimTarget): string | null {
  const host = claimAddress(server)?.host;
  // Its own label, because a host with a CNAME can't also hold a TXT record.
  return host && !isIpLiteral(host)
    ? `_birdflop.${host.toLowerCase().replace(/\.$/, '')}`
    : null;
}

/** Whether the code is in the server's DNS or its live MOTD right now. */
export async function hasClaimProof(
  server: ClaimTarget,
  code: string
): Promise<boolean> {
  const address = claimAddress(server);
  if (!address) return false;
  const dnsName = claimDnsName(server);
  const [records, status] = await Promise.all([
    dnsName ? dohTxt(dnsName) : [],
    // Uncached, so a MOTD changed a moment ago counts.
    pingStatus(address.edition, address.host, address.port),
  ]);
  return (
    records.some((record) => record.trim() === code) ||
    !!status.motd?.clean?.includes(code)
  );
}
