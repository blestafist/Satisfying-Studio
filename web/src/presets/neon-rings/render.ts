import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { TAU } from '../ring-escape/physics.ts';
import type { createWorld } from '../ring-escape/physics.ts';
import { visibleArc } from '../ring-escape/render.ts';
import type { RingParameters } from '../ring-escape/schema.ts';
import { palettes, schema } from './schema.ts';

export function drawNeonRings(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: RingParameters, params: Parameters, frameTick: number, background?: BackgroundImage | null) {
  const visual = params as Parameters<typeof schema>;
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const palette = palettes[visual.palette as keyof typeof palettes] ?? palettes.ion;
  const [inner, middle, outer] = palette.hues;
  const shift = frameTick / TICKS_PER_SECOND * visual.hueSpeed;
  const glow = visual.glow / 100;
  const bloom = visual.bloom / 100;
  const trailOpacity = visual.trailOpacity / 100;

  ctx.save();
  ctx.resetTransform();
  fillBackground(ctx, width, height, visual.background, background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';

  for (const [i, ring] of world.rings.entries()) {
    const arc = visibleArc(ring, physics, frameTick);
    if (!arc) continue;
    const position = 2 * i / Math.max(1, world.rings.length - 1);
    const hue = shift + (position <= 1 ? inner + (middle - inner) * position : middle + (outer - middle) * (position - 1));
    const coreWidth = physics.thickness * 0.7;

    ctx.beginPath();
    ctx.arc(0, 0, arc.radius, arc.start, arc.end);
    ctx.strokeStyle = `hsl(${hue} 96% 57%)`;
    if (bloom > 0) {
      for (let layer = visual.glowLayers; layer > 0; layer--) {
        const spread = layer / visual.glowLayers;
        ctx.lineWidth = coreWidth + visual.glowRadius * (1 + 3 * spread);
        ctx.globalAlpha = arc.opacity * bloom * 0.28 * (1 - spread * 0.7) / visual.glowLayers;
        ctx.stroke();
      }
    }
    if (glow > 0) {
      ctx.lineWidth = coreWidth + visual.glowRadius;
      ctx.globalAlpha = arc.opacity * glow * 0.38;
      ctx.stroke();
    }
    if (visual.chroma > 0) {
      ctx.lineWidth = coreWidth;
      ctx.globalAlpha = arc.opacity * 0.45;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(0, 0, arc.radius + side * visual.chroma, arc.start, arc.end);
        ctx.strokeStyle = `hsl(${hue + side * 46} 94% 62%)`;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius, arc.start, arc.end);
    }
    ctx.lineWidth = coreWidth;
    ctx.globalAlpha = arc.opacity;
    ctx.strokeStyle = `hsl(${hue} 86% 82%)`;
    ctx.stroke();
  }

  ctx.strokeStyle = ctx.fillStyle = visual.ballColor;
  // frameTick can keep advancing in export after the world reaches its final state.
  const age = Math.max(0, frameTick - world.tick);
  for (const ball of world.balls) {
    const length = Math.min(ball.trail.length - 1, visual.trail);
    if (trailOpacity > 0) {
      for (let i = length; i > 0; i--) {
        const strength = Math.max(0, 1 - (i + age) / (length + 1));
        if (strength === 0) continue;
        const from = ball.trail.at(-i - 1)!;
        const to = ball.trail.at(-i)!;
        ctx.globalAlpha = strength ** 1.5 * trailOpacity;
        ctx.lineWidth = physics.radius * (0.24 + strength * 0.95);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = visual.ballLight / 100;
    ctx.shadowColor = visual.ballColor;
    ctx.shadowBlur = (glow + bloom * 0.5) * visual.glowRadius * scale * 2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, physics.radius, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}
