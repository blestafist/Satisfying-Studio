import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { TAU } from './physics.ts';
import type { createWorld, Ring } from './physics.ts';
import type { RingParameters } from './schema.ts';
import type { Parameters } from '../../simulation/preset.ts';

const palettes: Record<string, [number, number, number]> = {
  spectrum: [187, 412, 77], dusk: [217, 320, 73], mint: [108, 208, 72], heat: [310, 410, 76],
};
const haloCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

export function visibleArc(ring: Ring, physics: RingParameters, frameTick: number) {
  const progress = ring.removedAt === null ? 0 : Math.min(1, (frameTick - ring.removedAt) / 34);
  if (progress === 1 || ring.removedAt !== null && physics.outcome === 'remove') return null;
  const opening = physics.gap * Math.PI / 360 + progress;
  return {
    radius: ring.radius * (1 - 0.24 * progress),
    start: ring.angle + opening,
    end: ring.angle + TAU - opening,
    opacity: (1 - progress) * (ring.cleared && ring.removedAt === null ? 0.52 : 1),
  };
}

export function drawRingEscape(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: RingParameters, visual: Parameters, frameTick: number, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const glow = Number(visual.glow), trail = Number(visual.trail);
  const [start, end, lightness] = palettes[String(visual.palette)] ?? palettes.spectrum!;
  ctx.save();
  ctx.resetTransform();
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  let halo = haloCache.get(ctx);
  if (!halo) {
    halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 367);
    halo.addColorStop(0, 'rgba(131,100,240,.16)');
    halo.addColorStop(1, 'rgba(131,100,240,0)');
    haloCache.set(ctx, halo);
  }
  ctx.fillStyle = halo;
  ctx.fillRect(-367, -367, 734, 734);

  ctx.lineCap = 'round';
  ctx.lineWidth = physics.thickness;
  for (const [i, ring] of world.rings.entries()) {
    const arc = visibleArc(ring, physics, frameTick);
    if (!arc) continue;
    const fraction = i / Math.max(1, world.rings.length - 1);
    const hue = start + (end - start) * fraction;
    ctx.strokeStyle = `hsl(${hue} 89% ${lightness}%)`;
    ctx.globalAlpha = arc.opacity;
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius, arc.start, arc.end);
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
    ctx.globalAlpha = 1;
    if (glow > 0) {
      ctx.shadowColor = String(visual.ballColor);
      ctx.shadowBlur = glow * scale * 1.8;
    }
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, physics.radius, 0, TAU);
    ctx.fill();
    if (glow > 0) ctx.shadowBlur = 0;
  }
  ctx.restore();
}
