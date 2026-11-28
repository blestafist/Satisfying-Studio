import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import type { TrapParameters } from './schema.ts';

const palettes: Record<string, readonly string[]> = {
  candy: ['#ff7eb6', '#7ee0ff', '#ffd36e', '#9dff9a', '#c59bff', '#ff9f7a', '#6ef0d2', '#f3a6ff'],
  ocean: ['#5ec8ff', '#3ff0d0', '#8fa8ff', '#b2f5ff', '#5ef09a', '#7a8cff', '#9ee6ff', '#4fd1c5'],
  ember: ['#ff7a45', '#ffb347', '#ff4f6d', '#ffd166', '#ff8fa3', '#f9844a', '#ffe08a', '#e85d75'],
};

export function drawRotatingTraps(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: TrapParameters, visual: Parameters, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const palette = palettes[String(visual.palette)] ?? palettes.candy!;
  const glow = Number(visual.glow), trail = Number(visual.trail);
  const gap = physics.gap * Math.PI / 360;
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  ctx.strokeStyle = String(visual.arenaColor);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena + 1.5, 0, TAU);
  ctx.stroke();

  ctx.lineCap = 'round';
  for (let i = 0; i < physics.count; i++) {
    const t = world.trapAt(i, world.time);
    const color = palette[i % palette.length]!;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, t.angle + gap, t.angle + TAU - gap);
    if (glow > 0) {
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = physics.thickness + glow * 0.9;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = physics.thickness;
    ctx.stroke();
  }

  ctx.fillStyle = String(visual.ballColor);
  for (const ball of world.balls) {
    const length = Math.min(ball.trail.length - 1, trail);
    for (let i = length; i > 0; i--) {
      const point = ball.trail.at(-i - 1)!;
      const strength = 1 - i / (length + 1);
      ctx.globalAlpha = strength ** 2 * 0.3;
      ctx.beginPath();
      ctx.arc(point.x, point.y, physics.radius * (0.3 + strength * 0.5), 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (glow > 0) {
    ctx.shadowColor = String(visual.ballColor);
    ctx.shadowBlur = glow * scale * 1.5;
  }
  for (const ball of world.balls) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, physics.radius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
