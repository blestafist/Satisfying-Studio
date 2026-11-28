import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { LOOSE_NODE_LIFE_TICKS, RECENT_LIMIT, ROLLBACK_FADE_TICKS, TAU } from './physics.ts';
import type { Segment, createWorld } from './physics.ts';
import type { SpiralParameters } from './schema.ts';

type World = ReturnType<typeof createWorld>;

const DEG = Math.PI / 180;
const DIAMOND_EDGES: readonly [number, number][] = [
  [0, 2], [2, 1], [1, 3], [3, 0],
  [4, 0], [4, 1], [4, 2], [4, 3],
  [5, 0], [5, 1], [5, 2], [5, 3],
];

type NodeCache = {
  key: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sleeping: number;
  lastTick: number;
  wallPath: Path2D;
};

const nodeCache = new WeakMap<World, NodeCache>();

function traceSegments(path: Path2D, segs: readonly Segment[]) {
  if (segs.length === 0) return;
  path.moveTo(segs[0]!.ax, segs[0]!.ay);
  for (const s of segs) path.lineTo(s.bx, s.by);
}

function buildWallPath(world: World) {
  const path = new Path2D();
  traceSegments(path, world.spiralSegs);
  return path;
}

function drawSleepingNodes(ctx: CanvasRenderingContext2D, world: World, r: number, fill: string) {
  const path = new Path2D();
  for (let i = 0; i < world.total; i++) {
    if (world.awake[i] === 1) continue;
    const x = world.xs[i]!, y = world.ys[i]!;
    path.moveTo(x + r, y);
    path.arc(x, y, r, 0, TAU);
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.strokeStyle = 'rgba(130, 225, 255, 0.25)';
  ctx.lineWidth = 0.8;
  ctx.stroke(path);
}

function drawDiamond(ctx: CanvasRenderingContext2D, size: number, hue: number, yaw: number, glow: number, scale: number) {
  const pitch = 0.42 + 0.2 * Math.sin(yaw * 0.7);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const h = size * 1.35;
  const raw: readonly [number, number, number][] = [
    [size, 0, 0], [-size, 0, 0], [0, 0, size], [0, 0, -size], [0, -h, 0], [0, h, 0],
  ];
  const proj = raw.map(([vx, vy, vz]) => {
    const rx = vx * cy - vz * sy;
    const rz = vx * sy + vz * cy;
    const ry = vy * cp - rz * sp;
    const z = vy * sp + rz * cp;
    const p = 260 / (260 - z);
    return [rx * p, ry * p] as const;
  });

  const color = `hsl(${((hue % 360) + 360) % 360} 96% 64%)`;
  ctx.beginPath();
  for (const [a, b] of DIAMOND_EDGES) {
    const p1 = proj[a]!, p2 = proj[b]!;
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
  }
  ctx.strokeStyle = color;
  if (glow > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = glow * scale * 1.3;
  }
  ctx.lineWidth = 2.2;
  ctx.stroke();
  if (glow > 0) ctx.shadowBlur = 0;
}

export function drawSpiralBreaker(
  ctx: CanvasRenderingContext2D,
  world: World,
  physics: SpiralParameters,
  visual: Parameters,
  frameTick: number,
  background?: BackgroundImage | null,
) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const spiralColor = String(visual.spiralColor);
  const nodeColor = String(visual.nodeColor);
  const glow = Number(visual.glow);
  const sparks = Number(visual.sparks);
  const sparkLife = Number(visual.sparkLife);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  if (typeof document === 'undefined') {
    for (let i = 0; i < world.total; i++) {
      if (world.awake[i] === 1) continue;
      ctx.beginPath();
      ctx.arc(world.xs[i]!, world.ys[i]!, physics.nodeRadius, 0, TAU);
      ctx.fillStyle = nodeColor;
      ctx.fill();
    }
  } else {
    const key = `${width}|${height}|${nodeColor}`;
    let cached = nodeCache.get(world);
    const canErase = Boolean(
      cached
      && cached.key === key
      && world.sleeping <= cached.sleeping
      && world.tick >= cached.lastTick
      && (cached.sleeping === world.sleeping || world.recent.length < RECENT_LIMIT || world.recent[0]!.tick <= cached.lastTick),
    );
    if (!canErase) {
      const canvas = cached?.canvas ?? document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const gCtx = canvas.getContext('2d');
      if (gCtx) {
        gCtx.setTransform(1, 0, 0, 1, 0, 0);
        gCtx.globalCompositeOperation = 'source-over';
        gCtx.clearRect(0, 0, width, height);
        gCtx.setTransform(scale, 0, 0, scale, width / 2, height / 2);
        drawSleepingNodes(gCtx, world, physics.nodeRadius, nodeColor);
        cached = {
          key,
          canvas,
          ctx: gCtx,
          sleeping: world.sleeping,
          lastTick: world.tick,
          wallPath: cached?.wallPath ?? buildWallPath(world),
        };
        nodeCache.set(world, cached);
      }
    } else if (cached && cached.sleeping > world.sleeping) {
      cached.ctx.globalCompositeOperation = 'destination-out';
      cached.ctx.fillStyle = '#000';
      const eraseR = physics.nodeRadius + 1.2;
      for (let r = world.recent.length - 1; r >= 0; r--) {
        const entry = world.recent[r]!;
        if (entry.tick <= cached.lastTick) break;
        const cx = world.xs[entry.cell]!, cy = world.ys[entry.cell]!;
        cached.ctx.fillRect(cx - eraseR, cy - eraseR, eraseR * 2, eraseR * 2);
      }
      cached.ctx.globalCompositeOperation = 'source-over';
      cached.sleeping = world.sleeping;
      cached.lastTick = world.tick;
    } else if (cached) {
      cached.lastTick = world.tick;
    }

    if (cached) {
      ctx.save();
      ctx.resetTransform();
      ctx.drawImage(cached.canvas, 0, 0);
      ctx.restore();
    }
  }

  // Draw live physics blue balls knocked loose from the spiral corridor, fading out before piling up.
  if (world.looseNodes.length > 0) {
    ctx.fillStyle = nodeColor;
    ctx.strokeStyle = '#6fe3ff';
    ctx.lineWidth = 0.9;
    for (const n of world.looseNodes) {
      const life = Math.max(0, 1 - n.age / LOOSE_NODE_LIFE_TICKS);
      const alpha = Math.min(1, life * 1.45);
      const radius = physics.nodeRadius * (0.55 + 0.45 * alpha);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(n.x, n.y, radius, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (sparks > 0 && world.recent.length > 0) {
    let budget = 320;
    ctx.fillStyle = '#8cebff';
    for (let r = world.recent.length - 1; r >= 0 && budget > 0; r--) {
      const { cell, tick } = world.recent[r]!;
      const age = (frameTick - tick) * STEP;
      if (age < 0) continue;
      if (age >= sparkLife) break;
      const random = seededRandom(cell * 0x9e3779b1 ^ tick);
      const fade = 1 - age / sparkLife;
      ctx.globalAlpha = fade * 0.9;
      for (let j = 0; j < sparks && budget > 0; j++, budget--) {
        const a = random() * TAU;
        const d = (22 + random() * 85) * age;
        const s = 1.6 * fade + 0.6;
        ctx.fillRect(world.xs[cell]! + Math.cos(a) * d - s * 0.5, world.ys[cell]! + Math.sin(a) * d - s * 0.5, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }

  const wallPath = nodeCache.get(world)?.wallPath ?? buildWallPath(world);
  ctx.strokeStyle = spiralColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (glow > 0) {
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = physics.thickness + glow * 0.85;
    ctx.stroke(wallPath);
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = physics.thickness;
  ctx.stroke(wallPath);

  const yaw = frameTick * STEP * Number(visual.diamondSpeed) * DEG;
  const hue = frameTick * STEP * Number(visual.hueSpeed);
  drawDiamond(ctx, Math.min(24, physics.inner * 0.42), hue, yaw, glow, scale);

  const ballColor = String(visual.ballColor);
  ctx.fillStyle = ballColor;
  if (glow > 0) {
    ctx.shadowColor = ballColor;
    ctx.shadowBlur = glow * scale * 1.4;
  }
  for (const ball of world.balls) {
    ctx.globalAlpha = ball.triggeredNext ? Math.max(0, 1 - ball.rollbackTicks / ROLLBACK_FADE_TICKS) : 1;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, physics.ballRadius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
