import { createServer, type AddressInfo, type Server } from 'node:net';
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { sendVotifierV2 } from '../votifier';

const TOKEN = 'test-token';
const CHALLENGE = 'abc123';
const MAGIC = Buffer.from([0x73, 0x3a]);
const vote = {
  username: 'Steve',
  serviceName: 'birdflop.com',
  address: '127.0.0.1',
  timestamp: 1700000000000,
};

let server: Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});

// A NuVotifier stand-in. With `lazy`, it stays silent until the client sends
// data, like a server behind Minehut's proxy.
async function startServer(lazy: boolean, response = '{"status":"ok"}\r\n') {
  const chunks: Buffer[] = [];
  server = createServer((sock) => {
    const greet = () => sock.write(`VOTIFIER 2 ${CHALLENGE}\n`);
    if (lazy) sock.once('data', greet);
    else greet();
    sock.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
      const all = Buffer.concat(chunks);
      if (all.length < 4 || all.length < 4 + all.readUInt16BE(2)) return;
      sock.end(response);
    });
  });
  await new Promise<void>((resolve) =>
    server!.listen(0, '127.0.0.1', () => resolve())
  );
  const { port } = server.address() as AddressInfo;
  return { config: { host: '127.0.0.1', port, token: TOKEN }, chunks };
}

function expectValidFrame(frame: Buffer) {
  expect(frame.subarray(0, 2)).toEqual(MAGIC);
  expect(frame.readUInt16BE(2)).toBe(frame.length - 4);
  const { payload, signature } = JSON.parse(frame.subarray(4).toString());
  expect(JSON.parse(payload)).toEqual({ ...vote, challenge: CHALLENGE });
  expect(signature).toBe(
    createHmac('sha256', TOKEN).update(payload).digest('base64')
  );
}

describe('sendVotifierV2', () => {
  it('sends nothing before the greeting when the server greets first', async () => {
    const { config, chunks } = await startServer(false);
    expect(await sendVotifierV2(config, vote)).toEqual({ delivered: true });
    // Older VotifierPlus builds need the frame to arrive in one piece.
    expect(chunks[0].length).toBeGreaterThan(4);
    expectValidFrame(Buffer.concat(chunks));
  });

  it('sends the magic early, and only once, when no greeting arrives', async () => {
    const { config, chunks } = await startServer(true);
    expect(await sendVotifierV2(config, vote)).toEqual({ delivered: true });
    expect(chunks[0]).toEqual(MAGIC);
    expectValidFrame(Buffer.concat(chunks));
  });

  it('counts a close without a response as delivered after a normal send', async () => {
    const { config } = await startServer(false, '');
    expect(await sendVotifierV2(config, vote)).toEqual({ delivered: true });
  });

  it('does not count a close without a response as delivered after an early magic', async () => {
    const { config } = await startServer(true, '');
    expect(await sendVotifierV2(config, vote)).toMatchObject({
      delivered: false,
      reason: 'rejected',
    });
  });
});
