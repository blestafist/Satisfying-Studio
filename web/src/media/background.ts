export type BackgroundImage = {
  name: string;
  source: CanvasImageSource;
  width: number;
  height: number;
  dim: number;
  close?: () => void;
};

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const DEFAULT_BG_DIM = 0.25;
const MAX_IMAGE_SIDE = 1920;

const backdropCache = new WeakMap<BackgroundImage, { key: string; canvas: HTMLCanvasElement }>();

function drawScaledBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  image: BackgroundImage,
) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  const scale = Math.max(width / image.width, height / image.height);
  const drawW = image.width * scale;
  const drawH = image.height * scale;
  ctx.drawImage(image.source, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  if (image.dim > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.95, Math.max(0, image.dim))})`;
    ctx.fillRect(0, 0, width, height);
  }
}

/** Fills the canvas with the solid fallback color, then draws a cached cover-fitted background image and optional dark overlay. */
export function fillBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  image?: BackgroundImage | null,
) {
  if (!image || image.width <= 0 || image.height <= 0) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (typeof document === 'undefined') {
    drawScaledBackground(ctx, width, height, color, image);
    return;
  }
  const key = `${width}|${height}|${color}|${image.dim}`;
  const cached = backdropCache.get(image);
  if (cached?.key === key) {
    ctx.drawImage(cached.canvas, 0, 0);
    return;
  }
  const offscreen = cached?.canvas ?? document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d', { alpha: false });
  if (!offCtx) {
    drawScaledBackground(ctx, width, height, color, image);
    return;
  }
  drawScaledBackground(offCtx, width, height, color, image);
  backdropCache.set(image, { key, canvas: offscreen });
  ctx.drawImage(offscreen, 0, 0);
}

/** Decodes an uploaded image file into a bounded-size independent GPU/canvas source without retaining blob URLs. */
export async function loadBackgroundImage(file: File, dim = DEFAULT_BG_DIM): Promise<BackgroundImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    if (natW <= 0 || natH <= 0) throw new Error('Invalid image dimensions.');
    const capScale = Math.min(1, MAX_IMAGE_SIDE / Math.max(natW, natH));
    const width = Math.max(1, Math.round(natW * capScale));
    const height = Math.max(1, Math.round(natH * capScale));
    if (capScale === 1 && typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(img);
        return { name: file.name, source: bitmap, width, height, dim, close: () => bitmap.close() };
      } catch {
        // Fallback below for formats (e.g. some SVG paths) where createImageBitmap rejects.
      }
    }
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const copyCtx = copy.getContext('2d');
    if (copyCtx) {
      copyCtx.drawImage(img, 0, 0, width, height);
      return {
        name: file.name,
        source: copy,
        width,
        height,
        dim,
        close: () => { copy.width = 0; copy.height = 0; },
      };
    }
    throw new Error('Could not decode image.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
