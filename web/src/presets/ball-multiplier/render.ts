import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import { actions } from './schema.ts';
import type { MultiplierParameters } from './schema.ts';

const palettes: Record<string, readonly string[]> = {
  arcade: ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#b388ff'],
  pastel: ['#ffc8dd', '#bde0fe', '#caffbf', '#fdffb6', '#e4c1f9'],
  neon: ['#39ff14', '#ff2fd6', '#00f0ff', '#fff200', '#ff6b00'],
};
const triggerTints = ['#4cc9f0', '#ffd166', '#ef476f', '#06d6a0'];

export function drawBallMultiplier(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: MultiplierParameters, visual: Parameters, frameTick: number, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const palette = palettes[String(visual.palette)] ?? palettes.arcade!;
  const glow = Number(visual.glow);
  const gap = physics.gap * Math.PI / 360;
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  ctx.strokeStyle = String(visual.arcColor);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena + 1.5, 0, TAU);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(physics.triggerRadius * 0.6)}px system-ui, sans-serif`;
  for (const [i, t] of world.triggers.entries()) {
    const tint = triggerTints[i]!;
    const flash = t.firedAt < 0 ? 0 : Math.max(0, 1 - (frameTick - t.firedAt) * STEP / 0.25);
    ctx.globalAlpha = 0.22 + 0.5 * flash;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(t.x, t.y, physics.triggerRadius, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(actions[t.action].split(' ')[0]!, t.x, t.y);
  }

  ctx.lineCap = 'round';
  ctx.lineWidth = physics.thickness;
  ctx.strokeStyle = String(visual.arcColor);
  ctx.shadowColor = String(visual.arcColor);
  ctx.shadowBlur = glow * scale;
  for (const arc of world.arcs) {
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius, arc.angle + gap, arc.angle + TAU - gap);
    ctx.stroke();
  }

  ctx.shadowBlur = glow * scale * 0.8;
  for (const b of world.balls) {
    const color = palette[b.color % palette.length]!;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
