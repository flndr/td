// Pictures to blobs and back, for the browser's store. Owner: KEEP.
// PNG: lossless with alpha, and every browser that has a canvas can write it (Safari cannot write WebP).
import type { KeepCodec } from './types';

type Encodable = { convertToBlob?: (o?: { type?: string }) => Promise<Blob>; toBlob?: (cb: (b: Blob | null) => void, type?: string) => void };

function canvasOf(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toBlob(c: Encodable): Promise<Blob> {
  if (typeof c.convertToBlob === 'function') return c.convertToBlob({ type: 'image/png' });
  return new Promise((res, rej) => c.toBlob!((b) => (b ? res(b) : rej(new Error('the canvas gave no picture'))), 'image/png'));
}

export const pngCodec: KeepCodec = {
  async encode(image, width, height) {
    const e = image as unknown as Encodable;
    if (typeof e.convertToBlob === 'function' || typeof e.toBlob === 'function') return toBlob(e);
    const c = canvasOf(width, height);
    const ctx = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) throw new Error('no 2D canvas to encode a picture');
    ctx.drawImage(image, 0, 0);
    return toBlob(c as unknown as Encodable);
  },
  async decode(blob) {
    if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  },
};
