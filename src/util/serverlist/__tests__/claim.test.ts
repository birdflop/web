import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { claimCode, claimDnsName, hasClaimProof } from '../claim';
import { pingStatus } from '../status';

vi.mock('../status', () => ({ pingStatus: vi.fn() }));

const java = {
  edition: 'java' as const,
  javaHost: 'Play.Example.com',
  javaPort: null,
  bedrockHost: null,
  bedrockPort: null,
};

function mockLive(txt: string[], motd: string | null) {
  const fetchMock = vi.fn((_url: string) =>
    Promise.resolve(
      Response.json({ Answer: txt.map((data) => ({ type: 16, data })) })
    )
  );
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(pingStatus).mockResolvedValue({
    online: motd !== null,
    motd: motd === null ? null : { raw: motd, clean: motd, html: null },
  } as Awaited<ReturnType<typeof pingStatus>>);
  return fetchMock;
}

describe('claimCode', () => {
  it('is stable, and different for every listing, account and secret', async () => {
    const code = await claimCode('secret', 1, 'user');
    expect(code).toMatch(/^birdflop-[0-9a-f]{16}$/);
    expect(await claimCode('secret', 1, 'user')).toBe(code);
    expect(await claimCode('secret', 2, 'user')).not.toBe(code);
    expect(await claimCode('secret', 1, 'other')).not.toBe(code);
    expect(await claimCode('other', 1, 'user')).not.toBe(code);
  });
});

describe('claimDnsName', () => {
  it('uses the listed address, and offers no DNS proof for an IP', () => {
    expect(claimDnsName(java)).toBe('_birdflop.play.example.com');
    expect(claimDnsName({ ...java, javaHost: '203.0.113.7' })).toBeNull();
    expect(
      claimDnsName({
        ...java,
        edition: 'bedrock',
        javaHost: null,
        bedrockHost: 'pe.example.com',
      })
    ).toBe('_birdflop.pe.example.com');
  });
});

describe('hasClaimProof', () => {
  const code = 'birdflop-0123456789abcdef';
  beforeEach(() => vi.clearAllMocks());

  it('accepts the code in DNS, including a split record', async () => {
    const fetchMock = mockLive([`"${code}"`], null);
    expect(await hasClaimProof(java, code)).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toContain(
      'name=_birdflop.play.example.com&type=TXT'
    );
    mockLive(['"birdflop-0123" "456789abcdef"'], null);
    expect(await hasClaimProof(java, code)).toBe(true);
  });

  it('accepts the code in the live MOTD', async () => {
    mockLive([], `My server ${code}`);
    expect(await hasClaimProof(java, code)).toBe(true);
  });

  it('refuses anything else', async () => {
    mockLive(['"birdflop-ffffffffffffffff"', '"v=spf1 -all"'], 'My server');
    expect(await hasClaimProof(java, code)).toBe(false);
    mockLive([], null);
    expect(await hasClaimProof(java, code)).toBe(false);
  });

  it('never looks up DNS for a bare IP address', async () => {
    const fetchMock = mockLive([`"${code}"`], 'My server');
    expect(
      await hasClaimProof({ ...java, javaHost: '203.0.113.7' }, code)
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
