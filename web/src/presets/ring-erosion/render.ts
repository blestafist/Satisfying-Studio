import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import type { ErosionParameters } from './schema.ts';

const palettes: Record<string, [number, number, number]> = { laser: [300, 180, 66], aurora: [140, 260, 64], mono: [230, 230, 86] };

export function drawRingErosion(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: ErosionParameters, visual: Parameters, frameTick: number, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const [from, to, lightness] = palettes[String(visual.palette)] ?? palettes.laser!;
  const glow = Number(visual.glow), trail = Number(visual.trail);
  const n = world.segments, arc = TAU / n;
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  ctx.lineCap = 'butt';
  for (const [i, ring] of world.rings.entries()) {
    const hue = from + (to - from) * i / Math.max(1, world.rings.length - 1);
    ctx.strokeStyle = `hsl(${hue} 90% ${lightness}%)`;
    const base = world.ringAngle(i, frameTick);
    // One path per ring keeps the draw cost flat in the number of segments.
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const s = world.strength[i * n + k]!;
      if (s <= 0) continue;
      ctx.moveTo(Math.cos(base + k * arc) * ring.radius, Math.sin(base + k * arc) * ring.radius);
      ctx.arc(0, 0, ring.radius, base + k * arc, base + (k + 1) * arc);
    }
    if (glow > 0) {
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = physics.thickness + glow * 0.9;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = physics.thickness;
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = String(visual.trailColor);
  for (const m of world.movers) {
    const length = Math.min(m.trail.length - 1, trail);
    const step = length > 40 ? 2 : 1;
    ctx.lineWidth = physics.size * 0.8;
    for (let i = length; i > 0; i -= step) {
      const prev = Math.max(0, i - step);
      const a = m.trail.at(-prev - 1)!, b = m.trail.at(-i - 1)!;
      ctx.globalAlpha = (1 - i / (length + 1)) ** 1.5 * 0.8;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  if (glow > 0) {
    ctx.shadowColor = String(visual.trailColor);
    ctx.shadowBlur = glow * scale * 1.5;
  }
  for (const m of world.movers) {
    ctx.beginPath();
    ctx.arc(m.x, m.y, physics.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
