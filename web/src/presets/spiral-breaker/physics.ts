import { STEP } from '../../simulation/clock.ts';
import type { SimEvent } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import type { SpiralParameters } from './schema.ts';

export const TAU = Math.PI * 2;
export const RECENT_LIMIT = 360;
const SEGMENTS_PER_TURN = 64;
// Bottom center (6 o'clock) entrance/exit mouth.
const MOUTH_ANGLE = Math.PI / 2;
const SOUND_COOLDOWN_TICKS = 4;
const MAX_LOOSE_BALLS = 200;
const MAX_SHOT_SPEED = 1800;
export const ROLLBACK_FADE_TICKS = 36;
export const LOOSE_NODE_LIFE_TICKS = 72;

export type Segment = { ax: number; ay: number; bx: number; by: number; lenSq: number };
export type WhiteBall = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevAngle: number;
  progress: number;
  peakProgress: number;
  triggeredNext: boolean;
  rollbackTicks: number;
  escaped: boolean;
};
export type LooseNode = { x: number; y: number; vx: number; vy: number; age: number };

function spiralRadius(t: number, maxTheta: number, inner: number, outer: number) {
  return inner + (outer - inner) * (t / maxTheta);
}

function buildSpiralSegments(p: SpiralParameters): Segment[] {
  const count = Math.round(p.turns * SEGMENTS_PER_TURN);
  const maxTheta = p.turns * TAU;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * maxTheta;
    const angle = MOUTH_ANGLE + t - maxTheta;
    const r = spiralRadius(t, maxTheta, p.inner, p.outer);
    pts.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
  }
  const out: Segment[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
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
  const rx = px - (s.ax + dx * t);
  const ry = py - (s.ay + dy * t);
  return { dSq: rx * rx + ry * ry, rx, ry };
}

export function createWorld(p: SpiralParameters, seed: number) {
  const random = seededRandom(seed);
  const spiralSegs = buildSpiralSegments(p);
  const wallHalf = p.thickness / 2;
  const ballWallDist = p.ballRadius + wallHalf;
  const nodeWallDist = p.nodeRadius + wallHalf;
  const maxTheta = p.turns * TAU;
  const corridor = (p.outer - p.inner) / p.turns;

  // Spatial bucket grid covering every spiral wall segment.
  const segBucket = Math.max(24, ballWallDist * 2 + 4);
  const extent = p.outer + 18;
  const gridDim = Math.ceil((extent * 2) / segBucket) + 1;
  const origin = -extent;
  const segBuckets: number[][] = Array.from({ length: gridDim * gridDim }, () => []);
  const pad = Math.max(ballWallDist, nodeWallDist + 2);
  for (let i = 0; i < spiralSegs.length; i++) {
    const s = spiralSegs[i]!;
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
      if (pointSegDistSq(x, y, spiralSegs[idx]!).dSq < cSq) return true;
    }
    return false;
  }

  function outerSpiralBoundAt(x: number, y: number) {
    const angle = Math.atan2(y, x);
    let diff = (MOUTH_ANGLE - angle) % TAU;
    if (diff < 0) diff += TAU;
    const tOuter = maxTheta - diff;
    return spiralRadius(tOuter, maxTheta, p.inner, p.outer);
  }

  // Hexagonal lattice of sleeping blue physics balls inside the constant-width spiral corridor.
  const dy = p.nodeSpacing * Math.sqrt(3) / 2;
  const rMin = p.inner + corridor * 0.12 + nodeWallDist;
  const nodeClear = nodeWallDist + 1.5;
  const cols = Math.ceil(p.outer / p.nodeSpacing) + 1;
  const rows = Math.floor(p.outer / dy);
  const rawX: number[] = [];
  const rawY: number[] = [];
  for (let row = -rows; row <= rows; row++) {
    const shift = row & 1 ? p.nodeSpacing / 2 : 0;
    for (let col = -cols; col <= cols; col++) {
      const x = col * p.nodeSpacing + shift;
      const y = row * dy;
      const d = Math.hypot(x, y);
      if (d < rMin || d > outerSpiralBoundAt(x, y) - nodeClear) continue;
      if (nearWall(x, y, nodeClear)) continue;
      rawX.push(x);
      rawY.push(y);
    }
  }
  const total = rawX.length;
  const xs = new Float32Array(rawX);
  const ys = new Float32Array(rawY);
  const awake = new Uint8Array(total);

  // Spatial bucket grid for fast wake-up when launched white balls strike blue nodes.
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

  const launchAngle = MOUTH_ANGLE - 0.24;
  const launchR = p.outer - corridor * 0.5;
  const substeps = Math.max(4, Math.ceil(MAX_SHOT_SPEED * STEP / Math.max(2, p.ballRadius * 0.4)));
  const dt = STEP / substeps;
  const damp = Math.exp(-p.drag * dt);
  const hitDistSq = (p.ballRadius + p.nodeRadius + 1) ** 2;
  const crystalHitDist = Math.min(24, p.inner * 0.45) + p.ballRadius;
  const looseNodes: LooseNode[] = [];
  const balls: WhiteBall[] = [];
  const recent: { cell: number; tick: number }[] = [];
  const events: SimEvent[] = [];
  let shotsFired = 0;
  let queuedShot = false;
  let lastSoundTick = -SOUND_COOLDOWN_TICKS;

  const world = {
    spiralSegs, xs, ys, awake, total, sleeping: total, woken: 0,
    balls, looseNodes, recent, shotsFired: 0, tick: 0, finished: false,
    step, drainEvents: () => events.splice(0),
  };

  function activeClimbers() {
    let count = 0;
    for (const b of balls) if (!b.triggeredNext) count++;
    return count;
  }

  function fireNextBall() {
    if (activeClimbers() >= p.maxBalls) {
      queuedShot = true;
      return;
    }
    queuedShot = false;
    const shotSpeed = Math.min(MAX_SHOT_SPEED, p.startSpeed + shotsFired * p.speedStep);
    shotsFired++;
    world.shotsFired = shotsFired;
    // Shoot tangentially counter-clockwise (right-then-up) from the bottom entrance.
    const tangent = launchAngle - Math.PI / 2;
    const x = launchR * Math.cos(launchAngle);
    const y = launchR * Math.sin(launchAngle);
    balls.push({
      x,
      y,
      vx: shotSpeed * Math.cos(tangent),
      vy: shotSpeed * Math.sin(tangent),
      prevAngle: Math.atan2(y, x),
      progress: 0,
      peakProgress: 0,
      triggeredNext: false,
      rollbackTicks: 0,
      escaped: false,
    });
  }

  fireNextBall();

  function collideWalls(body: { x: number; y: number; vx: number; vy: number }, radius: number, bounce: number) {
    const d = Math.hypot(body.x, body.y);
    if (d > p.outer + 18) return;
    const minSep = radius + wallHalf;
    const minSq = minSep * minSep;
    const gx = Math.min(gridDim - 1, Math.max(0, Math.floor((body.x - origin) / segBucket)));
    const gy = Math.min(gridDim - 1, Math.max(0, Math.floor((body.y - origin) / segBucket)));
    for (const idx of segBuckets[gy * gridDim + gx]!) {
      const { dSq, rx, ry } = pointSegDistSq(body.x, body.y, spiralSegs[idx]!);
      if (dSq >= minSq) continue;
      const dist = Math.sqrt(dSq);
      const nx = dist > 1e-9 ? rx / dist : 1;
      const ny = dist > 1e-9 ? ry / dist : 0;
      body.x += nx * (minSep - dist + 1e-4);
      body.y += ny * (minSep - dist + 1e-4);
      const approach = body.vx * nx + body.vy * ny;
      if (approach < 0) {
        body.vx -= (1 + bounce) * approach * nx;
        body.vy -= (1 + bounce) * approach * ny;
      }
    }
  }

  function wakeHitNodes(ball: WhiteBall) {
    if (Math.hypot(ball.x, ball.y) > p.outer) return;
    const reach = p.ballRadius + p.nodeRadius + 1;
    const bx0 = Math.max(0, Math.floor((ball.x - reach - origin) / nBucket));
    const bx1 = Math.min(nDim - 1, Math.floor((ball.x + reach - origin) / nBucket));
    const by0 = Math.max(0, Math.floor((ball.y - reach - origin) / nBucket));
    const by1 = Math.min(nDim - 1, Math.floor((ball.y + reach - origin) / nBucket));
    let anyWoken = false;
    for (let by = by0; by <= by1; by++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const b = by * nDim + bx;
        for (let k = starts[b]!; k < starts[b + 1]!; k++) {
          const cell = items[k]!;
          if (awake[cell] === 1) continue;
          const dx = xs[cell]! - ball.x;
          const dy = ys[cell]! - ball.y;
          if (dx * dx + dy * dy > hitDistSq) continue;
          awake[cell] = 1;
          world.sleeping--;
          world.woken++;
          anyWoken = true;
          recent.push({ cell, tick: world.tick });
          if (recent.length > RECENT_LIMIT) recent.shift();
          const d = Math.hypot(dx, dy) || 1;
          const kick = 90 + random() * 140;
          looseNodes.push({
            x: xs[cell]!,
            y: ys[cell]!,
            vx: ball.vx * 0.25 + (dx / d) * kick + (random() - 0.5) * 60,
            vy: ball.vy * 0.25 + (dy / d) * kick - 30 - random() * 50,
            age: 0,
          });
          if (looseNodes.length > MAX_LOOSE_BALLS) looseNodes.shift();
        }
      }
    }
    if (anyWoken && world.tick - lastSoundTick >= SOUND_COOLDOWN_TICKS) {
      lastSoundTick = world.tick;
      events.push({ kind: 'ring-pass', cleared: world.woken, total });
    }
  }

  function step() {
    if (world.finished) return;
    world.tick++;

    for (let s = 0; s < substeps; s++) {
      for (const ball of balls) {
        ball.vy += p.gravity * dt;
        ball.vx *= damp;
        ball.vy *= damp;
        const spd = Math.hypot(ball.vx, ball.vy);
        if (spd > MAX_SHOT_SPEED) {
          ball.vx *= MAX_SHOT_SPEED / spd;
          ball.vy *= MAX_SHOT_SPEED / spd;
        }
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        const d = Math.hypot(ball.x, ball.y);
        if (!ball.escaped && d > outerSpiralBoundAt(ball.x, ball.y) + p.ballRadius) {
          ball.escaped = true;
        }
        if (!ball.escaped) {
          collideWalls(ball, p.ballRadius, p.wallBounce);
          wakeHitNodes(ball);
          if (Math.hypot(ball.x, ball.y) <= crystalHitDist) {
            world.finished = true;
            events.push({ kind: 'ring-pass', cleared: world.woken + 1, total });
            break;
          }
        }
      }
      if (world.finished) break;

      for (const node of looseNodes) {
        node.vy += p.gravity * dt;
        node.x += node.vx * dt;
        node.y += node.vy * dt;
        collideWalls(node, p.nodeRadius, p.nodeBounce);
      }
    }

    if (world.finished) return;

    // Launch a stronger ball only once an active ball starts rolling backward or exits.
    for (const ball of balls) {
      const curAngle = Math.atan2(ball.y, ball.x);
      let delta = curAngle - ball.prevAngle;
      if (delta > Math.PI) delta -= TAU;
      else if (delta < -Math.PI) delta += TAU;
      ball.prevAngle = curAngle;
      ball.progress -= delta;
      if (ball.progress > ball.peakProgress) ball.peakProgress = ball.progress;

      if (!ball.triggeredNext && (ball.escaped || (ball.peakProgress - ball.progress > 0.045 && delta > 0.0015))) {
        ball.triggeredNext = true;
        queuedShot = true;
      }
      if (ball.triggeredNext) ball.rollbackTicks++;
    }

    const fallLimit = p.outer + 190;
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]!;
      const expired = b.rollbackTicks >= ROLLBACK_FADE_TICKS || (b.escaped && b.y > p.outer + 24);
      if (expired || b.y > fallLimit || Math.hypot(b.x, b.y) > p.outer + 260) {
        if (!b.triggeredNext) queuedShot = true;
        balls.splice(i, 1);
      }
    }
    for (let i = looseNodes.length - 1; i >= 0; i--) {
      const n = looseNodes[i]!;
      const spdSq = n.vx * n.vx + n.vy * n.vy;
      // Settle-accelerated aging prevents loose balls from pooling at the bottom of spiral loops.
      n.age += spdSq < 3600 ? 2 : 1;
      if (n.age >= LOOSE_NODE_LIFE_TICKS || n.y > fallLimit || Math.hypot(n.x, n.y) > p.outer + 260) {
        looseNodes.splice(i, 1);
      }
    }

    if ((queuedShot || activeClimbers() === 0) && activeClimbers() < p.maxBalls) {
      fireNextBall();
    }
  }

  return world;
}
