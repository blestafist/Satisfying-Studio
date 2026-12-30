import { splitLayout } from './layout.ts';
import type { Rect } from './layout.ts';

/** Destination rect for covering `sourceWidth × sourceHeight` over `rect`, cropping the overflow evenly. */
export function coverRect(rect: Rect, sourceWidth: number, sourceHeight: number): Rect {
  const scale = Math.max(rect.width / sourceWidth, rect.height / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

/** Clips to `rect` and lets `drawSource` paint the source scaled to cover it without distortion. */
export function paintCover(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  sourceWidth: number,
  sourceHeight: number,
  drawSource: (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) => void,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();
  if (sourceWidth > 0 && sourceHeight > 0) {
    const box = coverRect(rect, sourceWidth, sourceHeight);
    drawSource(ctx, box.x, box.y, box.width, box.height);
  }
  ctx.restore();
}

export function paintVideoElement(ctx: CanvasRenderingContext2D, rect: Rect, video: HTMLVideoElement) {
  paintCover(ctx, rect, video.videoWidth, video.videoHeight, (target, x, y, width, height) => target.drawImage(video, x, y, width, height));
}

export type VideoPainter = (ctx: CanvasRenderingContext2D, rect: Rect) => void;

export type CompositeFrame = {
  width: number;
  height: number;
  /** Preset share of the frame height, 0..1. */
  share: number;
  paintVideo: VideoPainter | null;
  drawBalls: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
};

/** Draws the video on top and the preset in the bottom region; the preset renders into a reused offscreen canvas. */
export function createCompositor() {
  let balls: HTMLCanvasElement | null = null;
  let ballsCtx: CanvasRenderingContext2D | null = null;
  return {
    draw(ctx: CanvasRenderingContext2D, { width, height, share, paintVideo, drawBalls }: CompositeFrame) {
      const layout = splitLayout(width, height, share);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (layout.video.width > 0 && layout.video.height > 0) {
        ctx.fillStyle = '#000';
        ctx.fillRect(layout.video.x, layout.video.y, layout.video.width, layout.video.height);
        if (paintVideo) {
          ctx.save();
          paintVideo(ctx, layout.video);
          ctx.restore();
        }
      }
      if (layout.balls.width > 0 && layout.balls.height > 0) {
        if (!balls) {
          balls = document.createElement('canvas');
          ballsCtx = balls.getContext('2d', { alpha: false });
        }
        if (!balls || !ballsCtx) throw new Error('Could not create the composition canvas.');
        if (balls.width !== layout.balls.width) balls.width = layout.balls.width;
        if (balls.height !== layout.balls.height) balls.height = layout.balls.height;
        ballsCtx.setTransform(1, 0, 0, 1, 0, 0);
        drawBalls(ballsCtx, balls.width, balls.height);
        ctx.drawImage(balls, layout.balls.x, layout.balls.y);
      }
      ctx.restore();
    },
    dispose() {
      if (balls) balls.width = balls.height = 0;
      balls = null;
      ballsCtx = null;
    },
  };
}
