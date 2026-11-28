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

/** Fills the canvas with the solid fallback color, then draws a cover-fitted background image and optional dark overlay. */
export function fillBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  image?: BackgroundImage | null,
) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  if (!image || image.width <= 0 || image.height <= 0) return;
  const scale = Math.max(width / image.width, height / image.height);
  const drawW = image.width * scale;
  const drawH = image.height * scale;
  ctx.drawImage(image.source, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  if (image.dim > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.95, Math.max(0, image.dim))})`;
    ctx.fillRect(0, 0, width, height);
  }
}

/** Decodes an uploaded image file into an independent GPU/canvas source without retaining blob URLs. */
export async function loadBackgroundImage(file: File, dim = DEFAULT_BG_DIM): Promise<BackgroundImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (width <= 0 || height <= 0) throw new Error('Invalid image dimensions.');
    if (typeof createImageBitmap === 'function') {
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
      copyCtx.drawImage(img, 0, 0);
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
