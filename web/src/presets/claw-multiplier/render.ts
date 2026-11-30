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

type GearCache = {
  key: string;
  canvas: HTMLCanvasElement;
  size: number;
};

let gearCache: GearCache | null = null;

function getGearSprite(radius: number, color: string): GearCache {
  const pad = Math.ceil(radius * 1.3);
  const size = pad * 2;
  const key = `${radius}|${color}`;
  if (gearCache && gearCache.key === key) return gearCache;

  if (typeof document === 'undefined') {
    return { key, canvas: null as unknown as HTMLCanvasElement, size };
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    const teeth = 14;
    const outerR = radius * 1.16;
    const innerR = radius * 0.86;
    g.translate(pad, pad);
    g.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * TAU;
      const step = TAU / teeth;
      g.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      g.lineTo(Math.cos(a0 + step * 0.18) * outerR, Math.sin(a0 + step * 0.18) * outerR);
      g.lineTo(Math.cos(a0 + step * 0.52) * outerR, Math.sin(a0 + step * 0.52) * outerR);
      g.lineTo(Math.cos(a0 + step * 0.7) * innerR, Math.sin(a0 + step * 0.7) * innerR);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 1.2;
    g.stroke();

    g.beginPath();
    g.arc(0, 0, radius * 0.55, 0, TAU);
    g.fillStyle = 'rgba(14, 17, 22, 0.85)';
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    g.lineWidth = 1.4;
    g.stroke();

    g.beginPath();
    g.arc(0, 0, radius * 0.22, 0, TAU);
    g.fillStyle = color;
    g.fill();
  }

  gearCache = { key, canvas, size };
  return gearCache;
}

function drawGearFallback(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, angle: number, color: string) {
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
  ctx.restore();
}

function drawClawArms(ctx: CanvasRenderingContext2D, claws: readonly Claw[], p: ClawMultiplierParameters, clawColor: string) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  for (const claw of claws) {
    const segs = clawArmGeometry(claw, p, p.spinSpeed * DEG);
    for (const s of segs) {
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(s.bx, s.by);
    }
  }

  ctx.strokeStyle = clawColor;
  ctx.lineWidth = p.armThickness;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(18, 22, 28, 0.65)';
  ctx.lineWidth = Math.max(2, p.armThickness * 0.36);
  ctx.stroke();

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
  const gearRadius = Math.max(18, physics.armThickness * 2.1);
  // Fit the full 360° swing of both claws inside the frame (with a small margin).
  const maxReach = physics.arena + Math.max(physics.clawLength + physics.armThickness * 0.5, gearRadius * 1.2) + 12;
  const scale = Math.min(width, height) / (2 * maxReach);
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

  // Outer circular arena with fast layered glow (avoids expensive per-frame shadowBlur).
  if (glow > 0) {
    ctx.save();
    ctx.strokeStyle = arenaColor;
    ctx.globalAlpha = Math.min(0.22, glow * 0.008);
    ctx.lineWidth = 4 + glow * 0.65;
    ctx.beginPath();
    ctx.arc(0, 0, physics.arena + 2, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = arenaColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena + 2, 0, TAU);
  ctx.stroke();

  // Batch balls by palette color: ~7 fill calls instead of N*2 individual calls.
  const palLen = palette.length;
  const r = physics.radius;
  const balls = world.balls;
  const n = balls.length;

  for (let c = 0; c < palLen; c++) {
    let started = false;
    for (let i = 0; i < n; i++) {
      const b = balls[i]!;
      if (b.color % palLen !== c) continue;
      if (!started) {
        ctx.beginPath();
        started = true;
      }
      ctx.moveTo(b.x + r, b.y);
      ctx.arc(b.x, b.y, r, 0, TAU);
    }
    if (started) {
      ctx.fillStyle = palette[c]!;
      ctx.fill();
    }
  }

  // Single batched specular highlight pass for all balls.
  if (n > 0) {
    const specOffset = r * 0.3;
    const specRadius = Math.max(1.5, r * 0.34);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const b = balls[i]!;
      const sx = b.x - specOffset;
      const sy = b.y - specOffset;
      ctx.moveTo(sx + specRadius, sy);
      ctx.arc(sx, sy, specRadius, 0, TAU);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fill();
  }

  // Clip burst shockwaves cleanly inside the arena, while claws rotate freely outside the circle.
  if (world.bursts.length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, physics.arena, 0, TAU);
    ctx.clip();

    for (const burst of world.bursts) {
      const age = (frameTick - burst.tick) * STEP;
      if (age < 0 || age > 0.35) continue;
      const t = age / 0.35;
      const tint = palette[burst.color % palLen]!;
      const ringR = 14 + t * physics.clawLength * 0.72;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.strokeStyle = tint;
      ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, ringR, 0, TAU);
      ctx.stroke();

      if (sparks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        const sr = Math.max(1, 3.2 * (1 - t));
        for (let i = 0; i < sparks; i++) {
          const a = (i / sparks) * TAU + (burst.tick % 17) * 0.19;
          const dist = 10 + t * physics.clawLength * (0.55 + ((i * 37) % 10) * 0.04);
          const sx = burst.x + Math.cos(a) * dist;
          const sy = burst.y + Math.sin(a) * dist;
          ctx.moveTo(sx + sr, sy);
          ctx.arc(sx, sy, sr, 0, TAU);
        }
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawClawArms(ctx, world.claws, physics, clawColor);

  // Mechanical gears fixed on the left & right rim, drawn from cached sprite.
  const sprite = getGearSprite(gearRadius, clawColor);
  for (const claw of world.claws) {
    if (sprite.canvas) {
      ctx.save();
      ctx.translate(claw.hx, claw.hy);
      ctx.rotate(claw.phase * claw.side);
      const half = sprite.size / 2;
      ctx.drawImage(sprite.canvas, -half, -half);
      ctx.restore();
    } else {
      drawGearFallback(ctx, claw.hx, claw.hy, gearRadius, claw.phase * claw.side, clawColor);
    }
  }

  ctx.restore();
}
