import { TICKS_PER_SECOND, STEP } from '../../simulation/clock.ts';
import type { SimEvent } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import type { ClawMultiplierParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const MAX_BURSTS = 24;
const CLOSE_GRACE_TICKS = 10;

export type Ball = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: number;
  graceSide: number;
  graceUntil: number;
  catchMask: number;
};

export type Claw = {
  side: -1 | 1;
  hx: number;
  hy: number;
  baseAngle: number;
  /** Phase in [0, TAU): 0 means both jaws meet inward into a closed diamond. */
  phase: number;
  flashTick: number;
  flashColor: number;
};

export type Burst = {
  x: number;
  y: number;
  tick: number;
  color: number;
};

export type Segment = {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  jaw: -1 | 1;
  omega: number;
};

/**
 * Computes the four segments of a claw:
 * - Upper jaw (`jaw = -1`) rotates clockwise (`+omega` in canvas +y-down coordinates)
 * - Lower jaw (`jaw = +1`) rotates counterclockwise (`-omega` in canvas +y-down coordinates)
 * At `phase === 0`, both arms meet along `baseAngle` to form a closed diamond.
 */
export function writeClawSegments(
  claw: Claw,
  p: ClawMultiplierParameters,
  spinRad: number,
  out: [Segment, Segment, Segment, Segment],
) {
  const eU = p.clawLength * 0.52;
  const eV = p.clawLength * 0.48;
  const tU = p.clawLength;
  const tV = p.armThickness * 0.28;

  for (let ji = 0; ji < 2; ji++) {
    const jaw: -1 | 1 = ji === 0 ? -1 : 1;
    const omega = jaw === -1 ? spinRad : -spinRad;
    const armAngle = claw.baseAngle + (jaw === -1 ? claw.phase : -claw.phase);
    const c = Math.cos(armAngle);
    const s = Math.sin(armAngle);
    const bend = claw.side === -1 ? jaw : -jaw;

    const ex = claw.hx + eU * c - (bend * eV) * s;
    const ey = claw.hy + eU * s + (bend * eV) * c;
    const tx = claw.hx + tU * c - (bend * tV) * s;
    const ty = claw.hy + tU * s + (bend * tV) * c;

    const idx = ji * 2;
    const s0 = out[idx]!;
    s0.ax = claw.hx; s0.ay = claw.hy; s0.bx = ex; s0.by = ey; s0.jaw = jaw; s0.omega = omega;
    const s1 = out[idx + 1]!;
    s1.ax = ex; s1.ay = ey; s1.bx = tx; s1.by = ty; s1.jaw = jaw; s1.omega = omega;
  }
}

export function clawArmGeometry(claw: Claw, p: ClawMultiplierParameters, spinRad: number): readonly Segment[] {
  const segs: [Segment, Segment, Segment, Segment] = [
    { ax: 0, ay: 0, bx: 0, by: 0, jaw: -1, omega: 0 },
    { ax: 0, ay: 0, bx: 0, by: 0, jaw: -1, omega: 0 },
    { ax: 0, ay: 0, bx: 0, by: 0, jaw: 1, omega: 0 },
    { ax: 0, ay: 0, bx: 0, by: 0, jaw: 1, omega: 0 },
  ];
  writeClawSegments(claw, p, spinRad, segs);
  return segs;
}

function insideClosedDiamond(u: number, v: number, p: ClawMultiplierParameters, radius: number) {
  if (u < radius * 0.35 || u > p.clawLength + radius * 0.5) return false;
  const eU = p.clawLength * 0.52;
  const eV = p.clawLength * 0.48;
  const halfH = u <= eU
    ? (u / eU) * eV
    : ((p.clawLength - u) / Math.max(1, p.clawLength - eU)) * eV;
  return Math.abs(v) <= Math.max(radius * 0.85, halfH + radius * 0.75);
}

function collideSegment(
  b: Ball,
  seg: Segment,
  claw: Claw,
  contact: number,
  bounce: number,
  cap: number,
): boolean {
  const dx = seg.bx - seg.ax;
  const dy = seg.by - seg.ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-9 ? Math.min(1, Math.max(0, ((b.x - seg.ax) * dx + (b.y - seg.ay) * dy) / lenSq)) : 0;
  const cx = seg.ax + dx * t;
  const cy = seg.ay + dy * t;
  const rx = b.x - cx;
  const ry = b.y - cy;
  const distSq = rx * rx + ry * ry;
  if (distSq >= contact * contact) return false;

  const dist = Math.sqrt(distSq);
  const nx = dist > 1e-9 ? rx / dist : 0;
  const ny = dist > 1e-9 ? ry / dist : seg.jaw;
  const overlap = contact - dist;
  b.x += nx * overlap;
  b.y += ny * overlap;

  const svx = -seg.omega * (cy - claw.hy);
  const svy = seg.omega * (cx - claw.hx);
  const rvx = b.vx - svx;
  const rvy = b.vy - svy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const impulse = -(1 + bounce) * vn;
    b.vx += impulse * nx;
    b.vy += impulse * ny;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > cap) {
      b.vx *= cap / sp;
      b.vy *= cap / sp;
    }
  }
  return true;
}

export function createWorld(p: ClawMultiplierParameters, seed: number) {
  const random = seededRandom(seed);
  const spinRad = p.spinSpeed * DEG;
  const offsetRad = p.phaseOffset * DEG;
  // Staggered phases: left starts sweeping inward (-105°), right is staggered by phaseOffset so they never close simultaneously.
  const leftStart = (TAU - 105 * DEG) % TAU;
  const rightStart = (leftStart - offsetRad + TAU) % TAU;

  const claws: [Claw, Claw] = [
    { side: -1, hx: -p.arena, hy: 0, baseAngle: 0, phase: leftStart, flashTick: -100, flashColor: 0 },
    { side: 1, hx: p.arena, hy: 0, baseAngle: Math.PI, phase: rightStart, flashTick: -100, flashColor: 0 },
  ];

  let nextId = 0;
  const balls: Ball[] = Array.from({ length: p.balls }, (_, i) => {
    const side = (i % 2 === 0 ? -1 : 1) * (random() < 0.5 ? 1 : -1);
    const angle = (random() * 2 - 1) * 0.42;
    const vx = side * p.speed * Math.cos(angle);
    const vy = p.speed * Math.sin(angle);
    const spread = Math.min(p.arena * 0.35, 36 + p.balls * 4);
    const px = p.balls === 1 ? (random() * 2 - 1) * 20 : (random() * 2 - 1) * spread;
    const py = p.balls === 1 ? -p.arena * 0.08 + (random() * 2 - 1) * 20 : (random() * 2 - 1) * spread;
    return {
      id: nextId++,
      x: px,
      y: py,
      vx,
      vy,
      r: p.radius,
      color: i,
      graceSide: 0,
      graceUntil: -1,
      catchMask: 0,
    };
  });

  const bursts: Burst[] = [];
  const events: SimEvent[] = [];
  const rimSpeed = Math.abs(spinRad) * p.clawLength;
  const contactWall = p.radius + p.armThickness / 2;
  const maxStepDist = Math.max(2, p.radius * 0.45);
  const substeps = Math.min(6, Math.max(2, Math.ceil(((p.cap + rimSpeed) * STEP) / maxStepDist)));
  const dt = STEP / substeps;

  // Reusable spatial hash grid and segment buffers for zero per-tick allocations.
  const cellSize = Math.max(8, p.radius * 2 + 1);
  const extent = p.arena + p.radius + 4;
  const gridDim = Math.ceil((extent * 2) / cellSize) + 2;
  const head = new Int32Array(gridDim * gridDim);
  const next = new Int32Array(p.maxBalls);
  const segBuffers: [[Segment, Segment, Segment, Segment], [Segment, Segment, Segment, Segment]] = [
    [
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: -1, omega: 0 },
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: -1, omega: 0 },
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: 1, omega: 0 },
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: 1, omega: 0 },
    ],
    [
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: -1, omega: 0 },
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: -1, omega: 0 },
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: 1, omega: 0 },
      { ax: 0, ay: 0, bx: 0, by: 0, jaw: 1, omega: 0 },
    ],
  ];

  const world = {
    claws,
    balls,
    bursts,
    tick: 0,
    multiplied: 0,
    snaps: 0,
    finished: false,
    step,
    drainEvents: () => events.splice(0),
  };

  function clampSpeed(b: Ball) {
    const s = Math.hypot(b.vx, b.vy);
    if (s > p.cap) {
      b.vx *= p.cap / s;
      b.vy *= p.cap / s;
    }
  }

  function clampInsideArena(b: Ball, bounceWall: boolean) {
    const limit = p.arena - b.r;
    const d = Math.hypot(b.x, b.y);
    if (d > limit) {
      const nx = d > 1e-9 ? b.x / d : 1;
      const ny = d > 1e-9 ? b.y / d : 0;
      b.x = nx * limit;
      b.y = ny * limit;
      if (bounceWall) {
        const out = b.vx * nx + b.vy * ny;
        if (out > 0) {
          const impulse = (1 + p.bounce) * out;
          b.vx -= impulse * nx;
          b.vy -= impulse * ny;
          clampSpeed(b);
        }
      }
    }
  }

  function resolveSnap(claw: Claw, ci: number) {
    const inwardX = -claw.side;
    const bit = 1 << ci;
    const invBit = ~bit;
    const captured: Ball[] = [];

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i]!;
      const u = (b.x - claw.hx) * inwardX;
      const v = b.y;
      if (insideClosedDiamond(u, v, p, b.r) || (b.catchMask & bit) !== 0) {
        captured.push(b);
      }
      b.catchMask &= invBit;
    }

    if (captured.length === 0) return;

    const atCap = balls.length >= p.maxBalls;
    if (atCap && p.onLimit === 'stop') return;

    const nextColor = p.colorMode === 'cycle' ? captured[0]!.color + 1 : captured[0]!.color;
    const graceUntil = world.tick + CLOSE_GRACE_TICKS;
    let spawned = 0;

    for (let i = 0; i < captured.length; i++) {
      const b = captured[i]!;
      if (p.colorMode === 'cycle') b.color = nextColor;
      b.graceSide = claw.side;
      b.graceUntil = graceUntil;

      const ejectAngle = (random() * 2 - 1) * 0.7;
      const ejectSpeed = Math.max(Math.hypot(b.vx, b.vy) * 0.75, p.releaseBoost);
      b.vx = inwardX * ejectSpeed * Math.cos(ejectAngle);
      b.vy = ejectSpeed * Math.sin(ejectAngle);
      clampSpeed(b);

      const free = p.maxBalls - balls.length;
      const extra = Math.min(p.multiplier - 1, free);
      for (let k = 0; k < extra; k++) {
        const a = (TAU * (k + 1)) / p.multiplier + (random() * 2 - 1) * 0.25;
        const offsetR = Math.min(b.r * 0.75, 8);
        const cx = b.x + Math.cos(a) * offsetR;
        const cy = b.y + Math.sin(a) * offsetR;
        const spread = (random() * 2 - 1) * 0.8;
        const speed = ejectSpeed * (0.85 + random() * 0.35);
        const nb: Ball = {
          id: nextId++,
          x: cx,
          y: cy,
          vx: inwardX * speed * Math.cos(spread),
          vy: speed * Math.sin(spread),
          r: p.radius,
          color: p.colorMode === 'cycle' ? nextColor : b.color,
          graceSide: claw.side,
          graceUntil,
          catchMask: 0,
        };
        clampInsideArena(nb, false);
        clampSpeed(nb);
        balls.push(nb);
        spawned++;
      }
    }

    claw.flashTick = world.tick;
    claw.flashColor = nextColor;
    world.multiplied += spawned;
    world.snaps++;
    bursts.push({
      x: claw.hx + inwardX * p.clawLength * 0.52,
      y: 0,
      tick: world.tick,
      color: nextColor,
    });
    if (bursts.length > MAX_BURSTS) bursts.shift();
    events.push({ kind: 'ring-pass', cleared: world.snaps, total: p.maxBalls });
  }

  function resolveBallCollisions(applyImpulse: boolean) {
    head.fill(-1);
    const n = balls.length;
    for (let i = 0; i < n; i++) {
      const b = balls[i]!;
      const gx = Math.min(gridDim - 1, Math.max(0, Math.floor((b.x + extent) / cellSize)));
      const gy = Math.min(gridDim - 1, Math.max(0, Math.floor((b.y + extent) / cellSize)));
      const cell = gy * gridDim + gx;
      next[i] = head[cell]!;
      head[cell] = i;
    }

    const minDist = p.radius * 2;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < n; i++) {
      const a = balls[i]!;
      const gx = Math.min(gridDim - 1, Math.max(0, Math.floor((a.x + extent) / cellSize)));
      const gy = Math.min(gridDim - 1, Math.max(0, Math.floor((a.y + extent) / cellSize)));
      const x0 = Math.max(0, gx - 1);
      const x1 = Math.min(gridDim - 1, gx + 1);
      const y0 = Math.max(0, gy - 1);
      const y1 = Math.min(gridDim - 1, gy + 1);

      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          let j = head[cy * gridDim + cx]!;
          while (j !== -1) {
            if (j > i) {
              const b = balls[j]!;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dSq = dx * dx + dy * dy;
              if (dSq < minDistSq) {
                const d = Math.sqrt(dSq);
                const nx = d > 1e-6 ? dx / d : (i & 1 ? 1 : -1);
                const ny = d > 1e-6 ? dy / d : 0;
                const overlap = (minDist - d) * 0.5;
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                b.x += nx * overlap;
                b.y += ny * overlap;

                if (applyImpulse) {
                  const rvx = b.vx - a.vx;
                  const rvy = b.vy - a.vy;
                  const vn = rvx * nx + rvy * ny;
                  if (vn < 0) {
                    const jImp = -0.5 * (1 + p.ballBounce) * vn;
                    a.vx -= jImp * nx;
                    a.vy -= jImp * ny;
                    b.vx += jImp * nx;
                    b.vy += jImp * ny;
                  }
                }
              }
            }
            j = next[j]!;
          }
        }
      }
    }
  }

  function step() {
    world.tick++;
    const catchWindowStart = TAU - 85 * DEG;

    for (let s = 0; s < substeps; s++) {
      for (let ci = 0; ci < 2; ci++) {
        const claw = claws[ci]!;
        const prev = claw.phase;
        const nextPhase = prev + spinRad * dt;
        const wrapped = nextPhase >= TAU;
        claw.phase = wrapped ? nextPhase - TAU : nextPhase;
        writeClawSegments(claw, p, spinRad, segBuffers[ci]!);
        if (wrapped) {
          resolveSnap(claw, ci);
        } else if (claw.phase < catchWindowStart && prev >= catchWindowStart) {
          const invBit = ~(1 << ci);
          for (let i = 0; i < balls.length; i++) balls[i]!.catchMask &= invBit;
        }
      }

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i]!;
        b.vy += p.gravity * dt;
        clampSpeed(b);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }

      if (balls.length > 1) {
        resolveBallCollisions(true);
        if (s === substeps - 1 && balls.length > 48) resolveBallCollisions(false);
      }

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i]!;
        for (let ci = 0; ci < 2; ci++) {
          const claw = claws[ci]!;
          if (b.graceSide === claw.side && world.tick < b.graceUntil) continue;
          const segs = segBuffers[ci]!;
          let hit = false;
          for (let si = 0; si < 4; si++) {
            if (collideSegment(b, segs[si]!, claw, contactWall, p.bounce, p.cap)) hit = true;
          }
          if (hit && claw.phase >= catchWindowStart) {
            b.catchMask |= 1 << ci;
          }
        }
        clampInsideArena(b, true);
      }
    }
  }

  return world;
}
