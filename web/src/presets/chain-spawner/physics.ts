import { STEP } from '../../simulation/clock.ts';
import type { SimEvent } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import type { ChainSpawnerParameters } from './schema.ts';

export const TAU = Math.PI * 2;
export const COLOR_BUCKETS = 24;
const DEG = Math.PI / 180;
const SOUND_COOLDOWN_TICKS = 4;

export type HunterBall = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
};

function pointSegDistSq(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) {
    const rx = px - ax;
    const ry = py - ay;
    return rx * rx + ry * ry;
  }
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const rx = px - (ax + dx * t);
  const ry = py - (ay + dy * t);
  return rx * rx + ry * ry;
}

export function createWorld(p: ChainSpawnerParameters, seed: number) {
  const random = seededRandom(seed);
  const xs = new Float32Array(p.maxDots);
  const ys = new Float32Array(p.maxDots);
  const vxs = new Float32Array(p.maxDots);
  const vys = new Float32Array(p.maxDots);
  const colors = new Uint8Array(p.maxDots);

  let count = 0;
  let nextColorIndex = 0;

  function spawnDot(randomAngle: boolean) {
    if (count >= p.maxDots) return;
    const posA = random() * TAU;
    const posR = Math.sqrt(random()) * Math.max(1, p.spawnRadius * 0.55);
    const dirA = randomAngle ? random() * TAU : (random() * TAU);
    xs[count] = Math.cos(posA) * posR;
    ys[count] = Math.sin(posA) * posR;
    vxs[count] = Math.cos(dirA) * p.dotSpeed;
    vys[count] = Math.sin(dirA) * p.dotSpeed;
    colors[count] = nextColorIndex % COLOR_BUCKETS;
    nextColorIndex++;
    count++;
  }

  for (let i = 0; i < p.initialDots; i++) {
    spawnDot(true);
  }

  // Launch the large white ball from the upper side so gravity arcs it across the circle.
  const moveAngle = p.hunterAngle * DEG + (random() * 2 - 1) * 0.22;
  const startPosAngle = moveAngle + Math.PI + 0.34;
  const startDist = p.arena * 0.62;
  const hunter: HunterBall = {
    x: Math.cos(startPosAngle) * startDist,
    y: Math.min(Math.sin(startPosAngle) * startDist, -p.arena * 0.25),
    vx: Math.cos(moveAngle) * p.hunterSpeed,
    vy: Math.sin(moveAngle) * p.hunterSpeed,
    r: p.hunterRadius,
  };

  const events: SimEvent[] = [];
  let lastSoundTick = -SOUND_COOLDOWN_TICKS;
  const hitR = p.hunterRadius + p.dotRadius;
  const hitRSq = hitR * hitR;
  const exitR = p.arena + p.dotRadius;
  const exitRSq = exitR * exitR;
  const squareExtent = p.arena * 1.06;
  const squareDotLimit = squareExtent - p.dotRadius;
  const squareHunterLimit = squareExtent - p.hunterRadius;
  const hunterCap = Math.max(p.hunterSpeed * 1.35, 1100);

  const world = {
    xs,
    ys,
    vxs,
    vys,
    colors,
    hunter,
    get count() { return count; },
    tick: 0,
    kills: 0,
    escaped: 0,
    peak: count,
    finished: false,
    step,
    drainEvents: () => events.splice(0),
  };

  function stepHunter(dt: number) {
    if (p.gravity !== 0) hunter.vy += p.gravity * dt;
    const sp = Math.hypot(hunter.vx, hunter.vy);
    if (sp > hunterCap) {
      hunter.vx *= hunterCap / sp;
      hunter.vy *= hunterCap / sp;
    }
    hunter.x += hunter.vx * dt;
    hunter.y += hunter.vy * dt;

    if (p.outsideMode === 'clamp') {
      if (hunter.x < -squareHunterLimit) {
        hunter.x = -squareHunterLimit;
        if (hunter.vx < 0) hunter.vx = -hunter.vx * p.hunterBounce;
      } else if (hunter.x > squareHunterLimit) {
        hunter.x = squareHunterLimit;
        if (hunter.vx > 0) hunter.vx = -hunter.vx * p.hunterBounce;
      }
      if (hunter.y < -squareHunterLimit) {
        hunter.y = -squareHunterLimit;
        if (hunter.vy < 0) hunter.vy = -hunter.vy * p.hunterBounce;
      } else if (hunter.y > squareHunterLimit) {
        hunter.y = squareHunterLimit;
        if (hunter.vy > 0) hunter.vy = -hunter.vy * p.hunterBounce;
      }
      return;
    }

    const wall = p.arena - hunter.r;
    const d = Math.hypot(hunter.x, hunter.y);
    if (d > wall) {
      const nx = d > 1e-9 ? hunter.x / d : 1;
      const ny = d > 1e-9 ? hunter.y / d : 0;
      hunter.x = nx * wall;
      hunter.y = ny * wall;
      const out = hunter.vx * nx + hunter.vy * ny;
      if (out > 0) {
        const imp = (1 + p.hunterBounce) * out;
        hunter.vx -= imp * nx;
        hunter.vy -= imp * ny;
      }
    }
  }

  function removeDotAt(index: number) {
    count--;
    if (index < count) {
      xs[index] = xs[count]!;
      ys[index] = ys[count]!;
      vxs[index] = vxs[count]!;
      vys[index] = vys[count]!;
      colors[index] = colors[count]!;
    }
  }

  function step() {
    if (world.finished) return;
    world.tick++;

    // 1. Advance small colored dots linearly without gravity and handle circle exit.
    for (let i = count - 1; i >= 0; i--) {
      const nx = xs[i]! + vxs[i]! * STEP;
      const ny = ys[i]! + vys[i]! * STEP;

      if (p.outsideMode === 'vanish') {
        if (nx * nx + ny * ny > exitRSq) {
          removeDotAt(i);
          world.escaped++;
          continue;
        }
        xs[i] = nx;
        ys[i] = ny;
      } else {
        let cx = nx;
        let cy = ny;
        if (cx < -squareDotLimit) { cx = -squareDotLimit; vxs[i] = 0; vys[i] = 0; }
        else if (cx > squareDotLimit) { cx = squareDotLimit; vxs[i] = 0; vys[i] = 0; }
        if (cy < -squareDotLimit) { cy = -squareDotLimit; vxs[i] = 0; vys[i] = 0; }
        else if (cy > squareDotLimit) { cy = squareDotLimit; vxs[i] = 0; vys[i] = 0; }
        xs[i] = cx;
        ys[i] = cy;
      }
    }

    // 2. Advance the large white ball (2 substeps for crisp wall reflection) and check swept segment hits.
    const prevX = hunter.x;
    const prevY = hunter.y;
    stepHunter(STEP * 0.5);
    const midX = hunter.x;
    const midY = hunter.y;
    stepHunter(STEP * 0.5);
    const endX = hunter.x;
    const endY = hunter.y;

    // Find the first (closest) small dot the hunter sweeps through this tick.
    // We deliberately hit at most one dot per tick so the chain stays stable:
    // kill 1 → spawn spawnPerHit (default 2). No exponential pile-up.
    let firstHit = -1;
    let firstDistSq = Infinity;
    for (let i = count - 1; i >= 0; i--) {
      const px = xs[i]!;
      const py = ys[i]!;
      const d1 = pointSegDistSq(px, py, prevX, prevY, midX, midY);
      const d2 = pointSegDistSq(px, py, midX, midY, endX, endY);
      const d = Math.min(d1, d2);
      if (d <= hitRSq && d < firstDistSq) {
        firstDistSq = d;
        firstHit = i;
      }
    }

    if (firstHit >= 0) {
      removeDotAt(firstHit);
      world.kills++;
      const toSpawn = p.spawnPerHit;
      for (let k = 0; k < toSpawn && count < p.maxDots; k++) {
        spawnDot(true);
      }
      if (world.tick - lastSoundTick >= SOUND_COOLDOWN_TICKS) {
        lastSoundTick = world.tick;
        events.push({ kind: 'ring-pass', cleared: world.kills, total: p.maxDots });
      }
    }

    world.peak = Math.max(world.peak, count);
    if (count === 0) world.finished = true;
  }

  return world;
}
