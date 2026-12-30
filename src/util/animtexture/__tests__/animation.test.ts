import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import {
  buildTextureOutputs,
  createTexture,
  loadGifFrames,
  startTexturePreview,
} from '..';

function canvas() {
  const ctx = {
    drawImage: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    putImageData: vi.fn(),
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  return {
    ctx,
    element: {
      getContext: () => ctx,
      toDataURL: () => 'png',
    } as unknown as HTMLCanvasElement,
  };
}

function texture(...delays: number[]) {
  return {
    ...createTexture(),
    frames: delays.map((delay, i) => ({
      img: { src: String(i) } as HTMLImageElement,
      delay,
    })),
  };
}

describe('animated textures', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: () => canvas().element });
    vi.stubGlobal(
      'Image',
      class {
        onload?: () => void;
        set src(_src: string) {
          this.onload?.();
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('mirrors valid indices with their own durations, including the preview endpoint holds', () => {
    const t = texture(1, 2, 4);
    t.bounce = true;
    expect(JSON.parse(buildTextureOutputs(t).mcmeta)).toEqual({
      animation: {
        frames: [
          { index: 0, time: 1 },
          { index: 1, time: 2 },
          { index: 2, time: 4 },
          { index: 2, time: 4 },
          { index: 1, time: 2 },
          { index: 0, time: 1 },
        ],
      },
    });
  });

  it('keeps a single bouncing frame valid and skips empty textures', () => {
    const t = texture(0);
    t.bounce = true;
    expect(JSON.parse(buildTextureOutputs(t).mcmeta)).toEqual({
      animation: { frames: [{ index: 0, time: 1 }] },
    });
    expect(buildTextureOutputs(texture())).toEqual({ png: '', mcmeta: '' });
  });

  it('honors sync duration immediately and exports whole positive ticks', () => {
    const t = texture(2.7, NaN, -1);
    t.syncduration = true;
    expect(JSON.parse(buildTextureOutputs(t).mcmeta)).toEqual({
      animation: {
        frames: [
          { index: 0, time: 3 },
          { index: 1, time: 3 },
          { index: 2, time: 3 },
        ],
      },
    });
    t.syncduration = false;
    expect(JSON.parse(buildTextureOutputs(t).mcmeta)).toEqual({
      animation: {
        frames: [
          { index: 0, time: 3 },
          { index: 1, time: 1 },
          { index: 2, time: 1 },
        ],
      },
    });
  });

  it('draws frame zero immediately, advances on the exported schedule and cancels on cleanup', () => {
    vi.useFakeTimers();
    const t = texture(1, 2, 4);
    t.bounce = true;
    const { element, ctx } = canvas();
    const stop = startTexturePreview(element, t);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(49);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(601);
    expect(
      ctx.drawImage.mock.calls.map(([img]) => (img as HTMLImageElement).src)
    ).toEqual(['0', '1', '2', '2', '1', '0']);
    stop();
    t.frames = [];
    vi.advanceTimersByTime(1000);
    expect(ctx.drawImage).toHaveBeenCalledTimes(6);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('draws a static preview once and clears the previous sheet after removal', () => {
    vi.useFakeTimers();
    const t = texture(2);
    const { element, ctx } = canvas();
    const stop = startTexturePreview(element, t);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    stop();
    t.lockdimensions = false;
    t.height = 8;
    expect(JSON.parse(buildTextureOutputs(t, element).mcmeta)).toEqual({
      animation: { width: 16, height: 8, frames: [{ index: 0, time: 2 }] },
    });
    expect(element.height).toBe(8);
    buildTextureOutputs(texture(), element);
    expect(element.height).toBe(0);
  });

  it.each([true, false])(
    'converts 100 ms to two ticks with a local palette: %s',
    async (local) => {
      // A 1x1 GIF89a with a 10-centisecond delay and a two-entry palette.
      const palette = '000000ffffff';
      const bytes = Uint8Array.from(
        Buffer.from(
          [
            '47494638396101000100',
            local ? '000000' : '800000' + palette,
            '21f904000a000000',
            '2c0000000001000100',
            local ? '80' + palette : '00',
            '02024401003b',
          ].join(''),
          'hex'
        )
      );
      const frames = await loadGifFrames(bytes.buffer);
      expect(frames.map((frame) => frame.delay)).toEqual([2]);
    }
  );
});
