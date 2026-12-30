import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import * as textures from '..';
import { cancelTextureImport, importTextureFrames } from '../imports';

function frame(src: string): textures.AnimtextureFrame {
  return { img: { src } as HTMLImageElement, delay: 1 };
}

function delayed<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('texture imports', () => {
  beforeEach(() => {
    vi.spyOn(textures, 'loadFramesFromBlob').mockImplementation(
      async (file) => [frame(await file.text())]
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps a pending URL on its own texture when another tab loads a file', async () => {
    const download = delayed<Response>();
    const fetchImage = vi.fn(() => download.promise);
    vi.stubGlobal('fetch', fetchImage);
    const first = textures.createTexture();
    const second = textures.createTexture(2);
    const loading = importTextureFrames(
      first,
      'https://cdn.discordapp.com/emojis/123.webp?size=128',
      false
    );
    await importTextureFrames(second, [new Blob(['second'])], false);
    download.resolve(new Response('first'));
    await loading;
    expect(fetchImage).toHaveBeenCalledWith(
      new URL('https://cdn.discordapp.com/emojis/123.gif'),
      expect.anything()
    );
    expect(first.frames).toEqual([frame('first')]);
    expect(second.frames).toEqual([frame('second')]);
  });

  it('keeps resolving relative image URLs against the current page', async () => {
    vi.stubGlobal(
      'location',
      new URL('https://example.com/resources/animtexture/')
    );
    const fetchImage = vi.fn(() => Promise.resolve(new Response('local')));
    vi.stubGlobal('fetch', fetchImage);
    const t = textures.createTexture();
    await importTextureFrames(t, '/images/local.png', false);
    expect(fetchImage).toHaveBeenCalledWith(
      new URL('https://example.com/images/local.png'),
      expect.anything()
    );
    expect(t.frames).toEqual([frame('local')]);
  });

  it('ignores a stale decode and any queued appends after a replacement', async () => {
    const t = textures.createTexture();
    const slow = delayed<textures.AnimtextureFrame[]>();
    vi.mocked(textures.loadFramesFromBlob).mockReturnValueOnce(slow.promise);
    const original = importTextureFrames(t, [new Blob(['slow'])], false);
    const append = importTextureFrames(t, [new Blob(['queued'])], true);
    await importTextureFrames(t, [new Blob(['latest'])], false);
    slow.resolve([frame('slow')]);
    await Promise.all([original, append]);
    expect(t.frames).toEqual([frame('latest')]);
    expect(textures.loadFramesFromBlob).toHaveBeenCalledTimes(2);
  });

  it('retains file and selection order when appending', async () => {
    const t = textures.createTexture();
    const slow = delayed<textures.AnimtextureFrame[]>();
    vi.mocked(textures.loadFramesFromBlob).mockReturnValueOnce(slow.promise);
    const original = importTextureFrames(t, [new Blob(['one'])], true);
    const next = importTextureFrames(
      t,
      [new Blob(['two']), new Blob(['three'])],
      true
    );
    slow.resolve([frame('one')]);
    await Promise.all([original, next]);
    expect(t.frames).toEqual(['one', 'two', 'three'].map(frame));
  });

  it('keeps existing frames on failure, reports HTTP status and lets later imports proceed', async () => {
    const t = textures.createTexture();
    t.frames = [frame('old')];
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response(null, { status: 404 }))
    );
    const failed = importTextureFrames(
      t,
      'https://example.com/missing.gif',
      false
    );
    const append = importTextureFrames(t, [new Blob(['new'])], true);
    await expect(failed).rejects.toThrow('404');
    await append;
    expect(t.frames).toEqual([frame('old'), frame('new')]);
    vi.mocked(textures.loadFramesFromBlob).mockResolvedValueOnce([]);
    await expect(importTextureFrames(t, [new Blob()], false)).rejects.toThrow(
      'No usable frames'
    );
    expect(t.frames).toEqual([frame('old'), frame('new')]);
  });

  it('aborts a removed texture without reporting a download failure', async () => {
    const t = textures.createTexture();
    vi.stubGlobal(
      'fetch',
      (_: URL, { signal }: RequestInit) =>
        new Promise<Response>((_, reject) =>
          signal?.addEventListener('abort', () => reject(new Error('aborted')))
        )
    );
    const loading = importTextureFrames(
      t,
      'https://example.com/old.gif',
      false
    );
    cancelTextureImport(t);
    await loading;
    expect(t.frames).toEqual([]);
    expect(textures.loadFramesFromBlob).not.toHaveBeenCalled();
  });
});
