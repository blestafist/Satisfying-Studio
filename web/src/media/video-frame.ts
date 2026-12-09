import { MP4_PROFILE, fitFrame } from './profile.ts';
import type { FrameSize } from './profile.ts';

/** Preserve the entire editor composition, including the space above and below the arena. */
export function createVideoFramePainter(size: FrameSize) {
  const fit = fitFrame(MP4_PROFILE, size);
  let composition: HTMLCanvasElement | undefined;
  return {
    draw(ctx: CanvasRenderingContext2D, drawScene: (ctx: CanvasRenderingContext2D) => void, backgroundColor: string) {
      if (fit.x === 0 && fit.y === 0 && size.width >= MP4_PROFILE.width) {
        drawScene(ctx);
        return;
      }
      if (!composition) {
        composition = document.createElement('canvas');
        // Keep 9:16 exact. Use at least the editor resolution so small outputs retain labels/details.
        const unit = Math.max(MP4_PROFILE.width / 9, Math.ceil(fit.width / 9));
        composition.width = unit * 9;
        composition.height = unit * 16;
      }
      const source = composition.getContext('2d', { alpha: false });
      if (!source) throw new Error('Could not create the composition canvas.');
      drawScene(source);
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.drawImage(composition, fit.x, fit.y, fit.width, fit.height);
    },
    dispose() {
      if (composition) composition.width = composition.height = 0;
      composition = undefined;
    },
  };
}
