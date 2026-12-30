import {
  type AnimtextureFrame,
  type AnimtextureTexture,
  loadFramesFromBlob,
} from '.';

const pending = new WeakMap<
  AnimtextureTexture,
  {
    controller: AbortController;
    done: Promise<void>;
  }
>();

export function cancelTextureImport(texture: AnimtextureTexture) {
  pending.get(texture)?.controller.abort();
  pending.delete(texture);
}

async function downloadImage(source: string, signal: AbortSignal) {
  const url = new URL(source, globalThis.location?.href);
  if (
    url.hostname === 'cdn.discordapp.com' &&
    url.pathname.startsWith('/emojis/') &&
    url.pathname.endsWith('.webp')
  ) {
    url.pathname = url.pathname.replace(/\.webp$/, '.gif');
    url.search = '';
  }
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Image download failed (HTTP ${response.status})`);
  return response.blob();
}

export async function importTextureFrames(
  texture: AnimtextureTexture,
  source: Blob[] | string,
  append: boolean
) {
  if (!source.length) return;

  // Replacements supersede all pending work for this texture. Appends share
  // a cancellation signal and must commit in selection order, even after a failure.
  if (!append) cancelTextureImport(texture);
  const previous = pending.get(texture);
  const controller = previous?.controller ?? new AbortController();
  const { signal } = controller;
  const load = async () => {
    if (signal.aborted) return;
    const files =
      typeof source === 'string'
        ? [await downloadImage(source, signal)]
        : source;
    const frames: AnimtextureFrame[] = [];
    for (const file of files) {
      if (signal.aborted) return;
      const decoded = await loadFramesFromBlob(file);
      if (!decoded.length) throw new Error('No usable frames in image');
      frames.push(...decoded);
    }
    if (signal.aborted) return;
    texture.frames = append ? [...texture.frames, ...frames] : frames;
  };

  const done = previous ? previous.done.then(load, load) : load();
  pending.set(texture, { controller, done });
  try {
    await done;
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    if (pending.get(texture)?.done === done) pending.delete(texture);
  }
}
