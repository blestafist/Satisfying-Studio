import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { halfExtent, inField, lattice } from './schema.ts';
import type { FieldParameters } from './schema.ts';

export const TAU = Math.PI * 2;
export const RECENT_LIMIT = 600;
const SCATTER = 0.35;

type Point = { x: number; y: number };
export type Ball = Point & { vx: number; vy: number };

export function createWorld(p: FieldParameters, seed: number) {
  const random = seededRandom(seed);
  const jitter = seededRandom(seed ^ 0x2545f491);
  const total = lattice(p);
  const xs = new Float32Array(total), ys = new Float32Array(total);
  let n = 0;
  lattice(p, (x, y) => {
    if (p.layout === 'scatter') {
      // Bounded jitter keeps the bucket index valid and the field without visible gaps.
      x += (jitter() * 2 - 1) * SCATTER * p.spacing;
      y += (jitter() * 2 - 1) * SCATTER * p.spacing;
    }
    xs[n] = x; ys[n] = y; n++;
  });
  const strength = new Uint8Array(total).fill(p.strength);
  const hitTick = new Int32Array(total).fill(-1);
  const hitBall = new Int8Array(total).fill(-1);
  const destroyedAt = new Int32Array(total).fill(-1);

  // Uniform bucket grid (CSR layout): a query visits only buckets that overlap the damage disc.
  const [hx, hy] = halfExtent(p);
  const bucket = Math.max(p.damage, 2 * p.spacing);
  const gx = Math.ceil((2 * hx + 2 * p.spacing) / bucket) + 1, gy = Math.ceil((2 * hy + 2 * p.spacing) / bucket) + 1;
  const ox = -hx - p.spacing, oy = -hy - p.spacing;
  const bucketOf = (x: number, y: number) => Math.floor((y - oy) / bucket) * gx + Math.floor((x - ox) / bucket);
  const starts = new Int32Array(gx * gy + 1);
  for (let i = 0; i < total; i++) starts[bucketOf(xs[i]!, ys[i]!) + 1]!++;
  for (let b = 0; b < gx * gy; b++) starts[b + 1]! += starts[b]!;
  const items = new Int32Array(total);
  const fill = starts.slice(0, -1);
  for (let i = 0; i < total; i++) items[fill[bucketOf(xs[i]!, ys[i]!)]!++] = i;

  const balls: Ball[] = Array.from({ length: p.balls }, () => {
    let x = 0, y = 0;
    for (let attempt = 0; attempt < 100; attempt++) {
      x = (random() * 2 - 1) * hx; y = (random() * 2 - 1) * hy;
      if (inField(p, x, y, p.radius + 1)) break;
      x = y = 0;
    }
    const heading = random() * TAU;
    return { x, y, vx: p.speed * Math.cos(heading), vy: p.speed * Math.sin(heading) };
  });

  const regenTicks = p.regen * TICKS_PER_SECOND;
  const damaged = new Set<number>();
  // Destruction events for effects; capped so mass destruction cannot grow memory.
  const recent: { cell: number; tick: number }[] = [];
  // A substep never moves farther than half the damage radius, so fast balls leave no gaps.
  const maxSpeed = p.speed + Math.abs(p.gravity) * 4;
  const substeps = Math.max(1, Math.ceil(maxSpeed * STEP / (0.5 * p.damage)));
  const dt = STEP / substeps;
  const world = { xs, ys, strength, destroyedAt, recent, balls, total, alive: total, tick: 0, finished: false, step };

  function erode(ball: Ball, id: number) {
    const r2 = p.damage * p.damage;
    const bx0 = Math.max(0, Math.floor((ball.x - p.damage - ox) / bucket)), bx1 = Math.min(gx - 1, Math.floor((ball.x + p.damage - ox) / bucket));
    const by0 = Math.max(0, Math.floor((ball.y - p.damage - oy) / bucket)), by1 = Math.min(gy - 1, Math.floor((ball.y + p.damage - oy) / bucket));
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
      const b = by * gx + bx;
      for (let k = starts[b]!; k < starts[b + 1]!; k++) {
        const cell = items[k]!;
        if (strength[cell] === 0 || hitTick[cell] === world.tick && hitBall[cell] === id) continue;
        if ((xs[cell]! - ball.x) ** 2 + (ys[cell]! - ball.y) ** 2 > r2) continue;
        hitTick[cell] = world.tick; hitBall[cell] = id;
        if (--strength[cell]! === 0) {
          world.alive--;
          destroyedAt[cell] = world.tick;
          recent.push({ cell, tick: world.tick });
          if (recent.length > RECENT_LIMIT) recent.shift();
        }
        if (regenTicks > 0) damaged.add(cell);
      }
    }
  }

  function bounce(ball: Ball) {
    if (p.shape === 'circle') {
      const wall = p.fieldRadius - p.radius, d = Math.hypot(ball.x, ball.y);
      if (d <= wall) return;
      const nx = ball.x / d, ny = ball.y / d, out = ball.vx * nx + ball.vy * ny;
      ball.x = nx * wall; ball.y = ny * wall;
      if (out > 0) { ball.vx -= 2 * out * nx; ball.vy -= 2 * out * ny; }
      return;
    }
    const wx = p.fieldWidth / 2 - p.radius, wy = p.fieldHeight / 2 - p.radius;
    if (Math.abs(ball.x) > wx) { ball.x = Math.sign(ball.x) * wx; ball.vx = -Math.sign(ball.x) * Math.abs(ball.vx); }
    if (Math.abs(ball.y) > wy) { ball.y = Math.sign(ball.y) * wy; ball.vy = -Math.sign(ball.y) * Math.abs(ball.vy); }
  }

  function step() {
    if (world.finished) return;
    world.tick++;
    for (let s = 0; s < substeps; s++) {
      for (const [id, ball] of balls.entries()) {
        ball.vy += p.gravity * dt;
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed > maxSpeed) { ball.vx *= maxSpeed / speed; ball.vy *= maxSpeed / speed; }
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        bounce(ball);
        erode(ball, id);
      }
    }
    if (regenTicks > 0) {
      for (const cell of damaged) {
        if (world.tick - hitTick[cell]! < regenTicks) continue;
        if (strength[cell] === 0) { world.alive++; destroyedAt[cell] = -1; }
        strength[cell] = p.strength;
        damaged.delete(cell);
      }
    } else if (world.alive === 0) world.finished = true;
  }

  return world;
}
