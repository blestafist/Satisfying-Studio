import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import type { TubeParameters } from './schema.ts';

export function drawRainbowTube(
  ctx: CanvasRenderingContext2D,
  world: ReturnType<typeof createWorld>,
  physics: TubeParameters,
  visual: Parameters,
  frameTick: number,
  background?: BackgroundImage | null,
) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const trailSeconds = Number(visual.trail);
  const trailStyle = String(visual.trailStyle);
  const hueSpeed = Number(visual.hueSpeed);
  const hueShift = Number(visual.hueShift);
  const glow = Number(visual.glow);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  const hueAt = (tick: number) => ((hueShift + tick * STEP * hueSpeed) % 360 + 360) % 360;

  if (trailSeconds > 0 && world.trail.length > 0) {
    const cutoff = frameTick - trailSeconds * TICKS_PER_SECOND;
    let start = 0;
    while (start < world.trail.length && world.trail[start]!.tick < cutoff) start++;

    if (trailStyle === 'ribbon') {
      ctx.lineCap = 'round';
      for (let i = Math.max(start + 1, 1); i < world.trail.length; i++) {
        const a = world.trail[i - 1]!;
        const b = world.trail[i]!;
        ctx.strokeStyle = `hsl(${hueAt(b.tick)} 94% 60%)`;
        ctx.lineWidth = b.r * 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    } else if (trailStyle === 'dots') {
      const span = Math.max(1, trailSeconds * TICKS_PER_SECOND);
      for (let i = start; i < world.trail.length; i++) {
        const pt = world.trail[i]!;
        const life = Math.max(0, 1 - (frameTick - pt.tick) / span);
        ctx.globalAlpha = life * 0.45;
        ctx.fillStyle = `hsl(${hueAt(pt.tick)} 95% 64%)`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.55 * life), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      for (let i = start; i < world.trail.length; i++) {
        const pt = world.trail[i]!;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, TAU);
        ctx.fillStyle = '#07070c';
        ctx.fill();
        ctx.strokeStyle = `hsl(${hueAt(pt.tick)} 95% 60%)`;
        ctx.lineWidth = Math.max(1.5, pt.r * 0.16);
        ctx.stroke();
      }
    }
  }

  const ringStroke = visual.ringSync === 'fixed'
    ? String(visual.ringColor)
    : `hsl(${hueAt(world.lastBounceTick)} 96% 62%)`;
  ctx.strokeStyle = ringStroke;
  ctx.lineWidth = physics.thickness;
  ctx.shadowColor = ringStroke;
  ctx.shadowBlur = glow * scale * 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena, 0, TAU);
  ctx.stroke();

  const ballColor = `hsl(${hueAt(frameTick)} 96% 66%)`;
  ctx.fillStyle = ballColor;
  ctx.shadowColor = ballColor;
  ctx.shadowBlur = glow * scale * 1.8;
  ctx.beginPath();
  ctx.arc(world.ball.x, world.ball.y, world.ball.r, 0, TAU);
  ctx.fill();
  ctx.restore();
}
