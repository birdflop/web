import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import { startPreviewLoop } from '../previewLoop';

describe('preview loop lifecycle', () => {
  const frames = new Map<number, FrameRequestCallback>();

  function advance(time: number) {
    const callbacks = Array.from(frames.values());
    frames.clear();
    callbacks.forEach((callback) => callback(time));
  }

  beforeEach(() => {
    let id = 0;
    vi.stubGlobal('performance', { now: () => 0 });
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
  });

  afterEach(() => {
    frames.clear();
    vi.unstubAllGlobals();
  });

  it('cancels the latest request after multiple frames and a text edit', () => {
    const first = vi.fn();
    const stop = startPreviewLoop(first);
    expect(first).toHaveBeenCalledOnce();
    advance(16);
    advance(32);
    stop();
    const next = vi.fn();
    const stopNext = startPreviewLoop(next);
    expect(frames.size).toBe(1);
    advance(48);
    expect(first).toHaveBeenCalledTimes(3);
    expect(next).toHaveBeenCalledTimes(2);
    stopNext();
    expect(frames.size).toBe(0);
  });

  it('reads the current TAB delay without restarting playback', () => {
    let delay = 50;
    const draw = vi.fn();
    const stop = startPreviewLoop(draw, () => delay);
    advance(40);
    expect(draw).not.toHaveBeenCalled();
    advance(50);
    delay = 100;
    advance(110);
    expect(draw).toHaveBeenCalledOnce();
    advance(150);
    expect(draw).toHaveBeenCalledTimes(2);
    stop();
    advance(300);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it('does not reschedule when a preview stops during a draw', () => {
    const stop = startPreviewLoop(
      () => stop(),
      () => 10
    );
    advance(16);
    expect(frames.size).toBe(0);
  });

  it('ignores a callback already dequeued when another preview unmounts it', () => {
    const draw = vi.fn();
    const stopFirst = startPreviewLoop(
      () => stopSecond(),
      () => 10
    );
    const stopSecond = startPreviewLoop(draw, () => 10);
    advance(16);
    expect(draw).not.toHaveBeenCalled();
    stopFirst();
    expect(frames.size).toBe(0);
  });
});
