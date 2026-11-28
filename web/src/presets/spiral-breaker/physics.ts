import { STEP } from '../../simulation/clock.ts';
import type { SimEvent } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import type { SpiralParameters } from './schema.ts';

export const TAU = Math.PI * 2;
export const RECENT_LIMIT = 400;
const SEGMENTS_PER_TURN = 48;
const SOUND_COOLDOWN_TICKS = 4;

export type Segment = { ax: number; ay: number; bx: number; by: number; lenSq: number };
export type Ball = { x: number; y: number; vx: number; vy: number };

function buildSegments(p: SpiralParameters): Segment[] {
  const count = Math.round(p.turns * SEGMENTS_PER_TURN);
  const maxTheta = p.turns * TAU;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const theta = (i / count) * maxTheta;
    const r = p.inner + (p.outer - p.inner) * (theta / maxTheta);
    pts.push({ x: r * Math.cos(theta), y: r * Math.sin(theta) });
  }
  const out: Segment[] = [];
  for (let i = 0; i < count; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, lenSq: dx * dx + dy * dy });
  }
  return out;
}

function pointSegDistSq(px: number, py: number, s: Segment) {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const t = s.lenSq > 1e-9 ? Math.min(1, Math.max(0, ((px - s.ax) * dx + (py - s.ay) * dy) / s.lenSq)) : 0;
  const cx = s.ax + dx * t;
  const cy = s.ay + dy * t;
  const rx = px - cx;
  const ry = py - cy;
  return { dSq: rx * rx + ry * ry, rx, ry };
}

export function createWorld(p: SpiralParameters, seed: number) {
  const random = seededRandom(seed);
  const segments = buildSegments(p);
  const wallHalf = p.thickness / 2;
  const ballWallDist = p.ballRadius + wallHalf;

  // Build spatial bucket grid for spiral wall segments.
  const segBucket = Math.max(24, ballWallDist * 2 + 4);
  const extent = p.outer + 16;
  const gridDim = Math.ceil((extent * 2) / segBucket) + 1;
  const origin = -extent;
  const segBuckets: number[][] = Array.from({ length: gridDim * gridDim }, () => []);
  const pad = Math.max(ballWallDist, p.nodeRadius + wallHalf + 2);
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]!;
    const x0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - pad - origin) / segBucket));
    const x1 = Math.min(gridDim - 1, Math.floor((Math.max(s.ax, s.bx) + pad - origin) / segBucket));
    const y0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - pad - origin) / segBucket));
    const y1 = Math.min(gridDim - 1, Math.floor((Math.max(s.ay, s.by) + pad - origin) / segBucket));
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) segBuckets[gy * gridDim + gx]!.push(i);
    }
  }

  function nearWall(x: number, y: number, clearance: number) {
    const gx = Math.min(gridDim - 1, Math.max(0, Math.floor((x - origin) / segBucket)));
    const gy = Math.min(gridDim - 1, Math.max(0, Math.floor((y - origin) / segBucket)));
    const cSq = clearance * clearance;
    for (const idx of segBuckets[gy * gridDim + gx]!) {
      if (pointSegDistSq(x, y, segments[idx]!).dSq < cSq) return true;
    }
    return false;
  }

  // Generate hex-packed nodes strictly inside the spiral corridor.
  const dy = p.nodeSpacing * Math.sqrt(3) / 2;
  const rMin = p.inner + p.nodeRadius + wallHalf + 2;
  const rMax = p.outer - p.nodeRadius - wallHalf - 2;
  const nodeClear = p.nodeRadius + wallHalf + 1.5;
  const cols = Math.ceil(rMax / p.nodeSpacing) + 1;
  const rows = Math.floor(rMax / dy);
  const rawX: number[] = [];
  const rawY: number[] = [];
  for (let row = -rows; row <= rows; row++) {
    const shift = row & 1 ? p.nodeSpacing / 2 : 0;
    for (let col = -cols; col <= cols; col++) {
      const x = col * p.nodeSpacing + shift;
      const y = row * dy;
      const d = Math.hypot(x, y);
      if (d < rMin || d > rMax) continue;
      if (nearWall(x, y, nodeClear)) continue;
      rawX.push(x);
      rawY.push(y);
    }
  }
  const total = rawX.length;
  const xs = new Float32Array(rawX);
  const ys = new Float32Array(rawY);
  const alive = new Uint8Array(total).fill(1);

  // Build spatial bucket grid for fast node smashing.
  const nBucket = Math.max(16, p.ballRadius + p.nodeRadius + 4);
  const nDim = Math.ceil((extent * 2) / nBucket) + 1;
  const bucketOf = (x: number, y: number) =>
    Math.min(nDim - 1, Math.max(0, Math.floor((y - origin) / nBucket))) * nDim
    + Math.min(nDim - 1, Math.max(0, Math.floor((x - origin) / nBucket)));
  const starts = new Int32Array(nDim * nDim + 1);
  for (let i = 0; i < total; i++) starts[bucketOf(xs[i]!, ys[i]!) + 1]!++;
  for (let b = 0; b < nDim * nDim; b++) starts[b + 1]! += starts[b]!;
  const items = new Int32Array(total);
  const fill = starts.slice(0, -1);
  for (let i = 0; i < total; i++) items[fill[bucketOf(xs[i]!, ys[i]!)]!++] = i;

  // Spawn balls inside the outer corridor loop cleanly away from walls.
  const maxTheta = p.turns * TAU;
  const corridor = (p.outer - p.inner) / p.turns;
  const balls: Ball[] = Array.from({ length: p.balls }, (_, i) => {
    const theta = maxTheta - (0.35 + (i / Math.max(1, p.balls)) * 0.65) * TAU;
    const r = p.inner + (p.outer - p.inner) * (theta / maxTheta) + corridor * 0.5;
    const x = r * Math.cos(theta);
    const y = r * Math.sin(theta);
    // Aim along the inward spiral tangent with slight cross-corridor bounce angle.
    const tangent = theta - Math.PI / 2 + (random() - 0.5) * 0.65;
    return { x, y, vx: p.speed * Math.cos(tangent), vy: p.speed * Math.sin(tangent) };
  });

  const maxSpeed = p.speed + Math.abs(p.gravity) * 0.6;
  const substeps = Math.max(2, Math.ceil(maxSpeed * STEP / Math.max(2, p.ballRadius * 0.4)));
  const dt = STEP / substeps;
  const innerStop = Math.max(20, p.inner * 0.55) + p.ballRadius;
  const outerStop = p.outer - wallHalf - p.ballRadius;
  const hitDistSq = (p.ballRadius + p.nodeRadius) ** 2;
  const recent: { cell: number; tick: number }[] = [];
  const events: SimEvent[] = [];
  let lastSoundTick = -SOUND_COOLDOWN_TICKS;

  const world = {
    segments, xs, ys, alive, total, aliveCount: total, smashed: 0,
    balls, recent, tick: 0, finished: false,
    step, drainEvents: () => events.splice(0),
  };

  function smashNodes(ball: Ball) {
    const reach = p.ballRadius + p.nodeRadius;
    const bx0 = Math.max(0, Math.floor((ball.x - reach - origin) / nBucket));
    const bx1 = Math.min(nDim - 1, Math.floor((ball.x + reach - origin) / nBucket));
    const by0 = Math.max(0, Math.floor((ball.y - reach - origin) / nBucket));
    const by1 = Math.min(nDim - 1, Math.floor((ball.y + reach - origin) / nBucket));
    let anySmashed = false;
    for (let by = by0; by <= by1; by++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const b = by * nDim + bx;
        for (let k = starts[b]!; k < starts[b + 1]!; k++) {
          const cell = items[k]!;
          if (alive[cell] === 0) continue;
          const dx = xs[cell]! - ball.x;
          const dy = ys[cell]! - ball.y;
          if (dx * dx + dy * dy > hitDistSq) continue;
          alive[cell] = 0;
          world.aliveCount--;
          world.smashed++;
          anySmashed = true;
          recent.push({ cell, tick: world.tick });
          if (recent.length > RECENT_LIMIT) recent.shift();
        }
      }
    }
    if (anySmashed && world.tick - lastSoundTick >= SOUND_COOLDOWN_TICKS) {
      lastSoundTick = world.tick;
      events.push({ kind: 'ring-pass', cleared: world.smashed, total });
    }
  }

  function collideSpiral(ball: Ball) {
    const gx = Math.min(gridDim - 1, Math.max(0, Math.floor((ball.x - origin) / segBucket)));
    const gy = Math.min(gridDim - 1, Math.max(0, Math.floor((ball.y - origin) / segBucket)));
    const minSq = ballWallDist * ballWallDist;
    for (const idx of segBuckets[gy * gridDim + gx]!) {
      const { dSq, rx, ry } = pointSegDistSq(ball.x, ball.y, segments[idx]!);
      if (dSq >= minSq) continue;
      const dist = Math.sqrt(dSq);
      const nx = dist > 1e-9 ? rx / dist : 1;
      const ny = dist > 1e-9 ? ry / dist : 0;
      ball.x += nx * (ballWallDist - dist + 1e-4);
      ball.y += ny * (ballWallDist - dist + 1e-4);
      const approach = ball.vx * nx + ball.vy * ny;
      if (approach < 0) {
        ball.vx -= 2 * approach * nx;
        ball.vy -= 2 * approach * ny;
      }
    }
  }

  function step() {
    if (world.finished) return;
    world.tick++;
    for (let s = 0; s < substeps; s++) {
      for (const ball of balls) {
        if (p.gravity !== 0) {
          ball.vy += p.gravity * dt;
        }
        const curSpeed = Math.hypot(ball.vx, ball.vy);
        if (p.gravity === 0 && curSpeed > 1e-6) {
          const k = p.speed / curSpeed;
          ball.vx *= k;
          ball.vy *= k;
        } else if (curSpeed > maxSpeed) {
          const k = maxSpeed / curSpeed;
          ball.vx *= k;
          ball.vy *= k;
        }

        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        collideSpiral(ball);

        const d = Math.hypot(ball.x, ball.y);
        if (d > outerStop) {
          const nx = ball.x / d, ny = ball.y / d;
          ball.x = nx * outerStop;
          ball.y = ny * outerStop;
          const out = ball.vx * nx + ball.vy * ny;
          if (out > 0) { ball.vx -= 2 * out * nx; ball.vy -= 2 * out * ny; }
        } else if (d < innerStop && d > 1e-6) {
          const nx = ball.x / d, ny = ball.y / d;
          ball.x = nx * innerStop;
          ball.y = ny * innerStop;
          const into = ball.vx * nx + ball.vy * ny;
          if (into < 0) { ball.vx -= 2 * into * nx; ball.vy -= 2 * into * ny; }
        }

        smashNodes(ball);
      }
    }
    if (world.aliveCount === 0) world.finished = true;
  }

  return world;
}
