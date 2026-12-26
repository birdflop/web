import type { RequestHandler } from '@qwik.dev/router';
import {
  colorFormats,
  generateOutput,
  rgbDefaults,
} from '@birdflop/rgbirdflop';
import { describe, expect, it } from 'vite-plus/test';
import { onGet, onPost } from '~/routes/api/v2/rgb';

async function request(
  handler: RequestHandler,
  input: Record<string, unknown>
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    query.set(key, typeof value === 'string' ? value : JSON.stringify(value));
  }
  try {
    await handler({
      query,
      parseBody: () => Promise.resolve(input),
      json: (status: number, body: unknown) => Response.json(body, { status }),
    } as unknown as Parameters<RequestHandler>[0]);
  } catch (response) {
    if (!(response instanceof Response)) throw response;
    return {
      status: response.status,
      body: await response.json(),
    };
  }
  throw new Error('Missing RGB response');
}

describe.each([
  ['GET', onGet],
  ['POST', onPost],
] as const)('%s /api/v2/rgb', (_, handler) => {
  it('keeps the default gradient when colors are omitted', async () => {
    expect(await request(handler, {})).toMatchObject({
      status: 200,
      body: {
        output: generateOutput(rgbDefaults),
        input: { colors: rgbDefaults.colors },
      },
    });
  });

  it('spaces string colors and shadow colors evenly', async () => {
    const input = {
      text: 'ABC',
      colors: ['#ff0000', '#00ff00', '#0000ff'],
      shadowColors: ['#222222', '#444444'],
      colorFormat: { color: 'JSON' },
      silent: true,
      bold: true,
    };
    const output = generateOutput({
      ...rgbDefaults,
      text: input.text,
      colors: [
        { hex: '#ff0000', pos: 0 },
        { hex: '#00ff00', pos: 50 },
        { hex: '#0000ff', pos: 100 },
      ],
      shadowColors: [
        { hex: '#222222', pos: 0 },
        { hex: '#444444', pos: 100 },
      ],
      colorFormat: input.colorFormat,
      baseFormatting: { bold: true },
    });
    expect(await request(handler, input)).toEqual({
      status: 200,
      body: { output },
    });
  });

  it('accepts a single hex string and preserves custom formatting', async () => {
    const response = await request(handler, {
      text: 'Hi',
      colors: ['123'],
      format: { color: 'MiniMessage', bold: '<bold>$t</bold>' },
      baseFormatting: { bold: true },
    });
    expect(response).toMatchObject({
      status: 200,
      body: { output: '<bold><color:#112233>Hi</color></bold>' },
    });
  });

  it('leaves explicit color positions intact', async () => {
    const input = {
      text: 'Birdflop',
      colors: [
        { hex: '#ff0000', pos: 0 },
        { hex: '#00ff00', pos: 20 },
        { hex: '#0000ff', pos: 100 },
      ],
      colorFormat: colorFormats[0],
    };
    expect(await request(handler, input)).toMatchObject({
      status: 200,
      body: { output: generateOutput({ ...rgbDefaults, ...input }) },
    });
  });

  it('rejects mixed strings and objects with a client error', async () => {
    const response = await request(handler, {
      colors: ['#123456', { hex: '#ffffff', pos: 100 }],
    });
    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty(
      'error',
      expect.stringMatching(/colors/i)
    );
  });
});

it('returns a client error for malformed GET JSON instead of using defaults', async () => {
  const response = await request(onGet, { colors: '[' });
  expect(response.status).toBe(400);
  expect(response.body).toHaveProperty(
    'error',
    expect.stringMatching(/colors/i)
  );
});
