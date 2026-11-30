import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { clawArmGeometry, TAU } from './physics.ts';
import type { Claw, createWorld } from './physics.ts';
import type { ClawMultiplierParameters } from './schema.ts';

const DEG = Math.PI / 180;

const palettes: Record<string, readonly string[]> = {
  vivid: ['#ff5a1f', '#19d648', '#2e68ff', '#ff2d70', '#ffd426', '#00d2c6', '#9b5de5'],
  arcade: ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#b388ff', '#ff7b54'],
  neon: ['#39ff14', '#ff2fd6', '#00f0ff', '#fff200', '#ff6b00', '#a855f7'],
  pastel: ['#ffadad', '#a0c4ff', '#caffbf', '#fdffb6', '#ffc6ff', '#9bf6ff'],
};

function drawGear(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, angle: number, color: string) {
  const teeth = 14;
  const outerR = radius * 1.16;
  const innerR = radius * 0.86;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * TAU;
    const step = TAU / teeth;
    ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    ctx.lineTo(Math.cos(a0 + step * 0.18) * outerR, Math.sin(a0 + step * 0.18) * outerR);
    ctx.lineTo(Math.cos(a0 + step * 0.52) * outerR, Math.sin(a0 + step * 0.52) * outerR);
    ctx.lineTo(Math.cos(a0 + step * 0.7) * innerR, Math.sin(a0 + step * 0.7) * innerR);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.55, 0, TAU);
  ctx.fillStyle = 'rgba(14, 17, 22, 0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.22, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.restore();
}

function drawClawArms(ctx: CanvasRenderingContext2D, claw: Claw, p: ClawMultiplierParameters, clawColor: string) {
  const segs = clawArmGeometry(claw, p, p.spinSpeed * DEG);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer metallic body
  ctx.strokeStyle = clawColor;
  ctx.lineWidth = p.armThickness;
  ctx.beginPath();
  for (const s of segs) {
    ctx.moveTo(s.ax, s.ay);
    ctx.lineTo(s.bx, s.by);
  }
  ctx.stroke();

  // Inner dark mechanical channel
  ctx.strokeStyle = 'rgba(18, 22, 28, 0.65)';
  ctx.lineWidth = Math.max(2, p.armThickness * 0.36);
  ctx.stroke();

  // Subtle rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = Math.max(1, p.armThickness * 0.14);
  ctx.stroke();

  ctx.restore();
}

export function drawClawMultiplier(
  ctx: CanvasRenderingContext2D,
  world: ReturnType<typeof createWorld>,
  physics: ClawMultiplierParameters,
  visual: Parameters,
  frameTick: number,
  background?: BackgroundImage | null,
) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const palette = palettes[String(visual.palette)] ?? palettes.vivid!;
  const arenaColor = String(visual.arenaColor);
  const clawColor = String(visual.clawColor);
  const glow = Number(visual.glow);
  const sparks = Number(visual.sparks);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  // Outer circular arena
  ctx.save();
  ctx.strokeStyle = arenaColor;
  ctx.lineWidth = 4;
  if (glow > 0) {
    ctx.shadowColor = arenaColor;
    ctx.shadowBlur = glow * scale * 0.7;
  }
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena + 2, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // Clip balls & internal bursts cleanly inside the circular arena
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena, 0, TAU);
  ctx.clip();

  // Balls with subtle glossy highlight
  const specOffset = physics.radius * 0.3;
  const specRadius = Math.max(1.5, physics.radius * 0.34);
  if (glow > 0 && world.balls.length <= 160) {
    ctx.shadowBlur = glow * scale * 0.5;
  }
  for (const b of world.balls) {
    const color = palette[b.color % palette.length]!;
    if (glow > 0 && world.balls.length <= 160) ctx.shadowColor = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.arc(b.x - specOffset, b.y - specOffset, specRadius, 0, TAU);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Snap burst shockwaves and sparks
  for (const burst of world.bursts) {
    const age = (frameTick - burst.tick) * STEP;
    if (age < 0 || age > 0.35) continue;
    const t = age / 0.35;
    const tint = palette[burst.color % palette.length]!;
    const ringR = 14 + t * physics.clawLength * 0.72;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - t) * 0.75;
    ctx.strokeStyle = tint;
    ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
    if (glow > 0) {
      ctx.shadowColor = tint;
      ctx.shadowBlur = glow * scale * 1.1;
    }
    ctx.beginPath();
    ctx.arc(burst.x, burst.y, ringR, 0, TAU);
    ctx.stroke();

    if (sparks > 0) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < sparks; i++) {
        const a = (i / sparks) * TAU + (burst.tick % 17) * 0.19;
        const dist = 10 + t * physics.clawLength * (0.55 + ((i * 37) % 10) * 0.04);
        const sx = burst.x + Math.cos(a) * dist;
        const sy = burst.y + Math.sin(a) * dist;
        const sr = Math.max(1, 3.2 * (1 - t));
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Mechanical claw arms inside the arena
  for (const claw of world.claws) {
    drawClawArms(ctx, claw, physics, clawColor);
  }
  ctx.restore();

  // Mechanical gears fixed on the left & right rim, rotating with the upper/lower arms
  const gearRadius = Math.max(18, physics.armThickness * 2.1);
  for (const claw of world.claws) {
    drawGear(ctx, claw.hx, claw.hy, gearRadius, claw.phase * claw.side, clawColor);
  }

  ctx.restore();
}
