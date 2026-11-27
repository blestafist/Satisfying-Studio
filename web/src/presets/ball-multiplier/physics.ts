import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { collide } from '../ring-escape/physics.ts';
import { MIN_RADIUS, SPLIT_SCALE } from './schema.ts';
import type { Action, MultiplierParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type Ball = { id: number; x: number; y: number; vx: number; vy: number; r: number; color: number; inside: number };
export type Trigger = { x: number; y: number; action: Action; readyAt: number; firedAt: number };

const multiply: Partial<Record<Action, number>> = { x2: 1, x3: 2, x5: 4, x10: 9, plus3: 3, plus10: 10 };

export function triggerLayout(p: MultiplierParameters) {
  const centre = p.arena - p.triggerRadius - 2;
  // Neighbours keep a 6-unit gap so a ball is never inside two triggers by layout alone.
  const step = 2 * Math.asin(Math.min(1, (p.triggerRadius + 3) / centre));
  return Array.from({ length: p.triggers }, (_, i) => {
    const a = Math.PI / 2 + (i - (p.triggers - 1) / 2) * step;
    return { x: centre * Math.cos(a), y: centre * Math.sin(a) };
  });
}

export function createWorld(p: MultiplierParameters, seed: number) {
  const random = seededRandom(seed);
  const arcs = Array.from({ length: p.arcs }, (_, i) => ({
    radius: p.arcInner + i * p.arcStep,
    angle: -Math.PI / 2 + random() * TAU,
    speed: p.spin * DEG * (p.direction === 'alternate' && i % 2 ? -1 : 1),
  }));
  const actionOf = [p.action1, p.action2, p.action3, p.action4] as Action[];
  const triggers: Trigger[] = triggerLayout(p).map((t, i) => ({ ...t, action: actionOf[i]!, readyAt: 0, firedAt: -1 }));
  let nextId = 0;
  const balls: Ball[] = Array.from({ length: p.balls }, () => {
    const a = random() * TAU, h = random() * TAU, d = random() * Math.max(0, (p.arcs ? p.arcInner - p.thickness : p.arena) / 2 - p.radius);
    return { id: nextId++, x: d * Math.cos(a), y: d * Math.sin(a), vx: p.speed * Math.cos(h), vy: p.speed * Math.sin(h), r: p.radius, color: 0, inside: 0 };
  });
  const gap = p.gap * DEG / 2;
  const rim = Math.max(0, ...arcs.map((arc) => Math.abs(arc.speed) * arc.radius));
  const substeps = Math.ceil((p.cap + rim) * STEP / (0.4 * (MIN_RADIUS + p.thickness / 2)));
  const dt = STEP / substeps;
  const cooldownTicks = Math.round(p.cooldown * TICKS_PER_SECOND);
  const world = { arcs, balls, triggers, tick: 0, fired: 0, peak: balls.length, finished: false, step };
  const response = { bounce: p.bounce, boost: p.boost, cap: p.cap };

  function limit(b: Ball) {
    const s = Math.hypot(b.vx, b.vy);
    if (s > p.cap) { b.vx *= p.cap / s; b.vy *= p.cap / s; }
  }

  // Copies start inside the trigger that spawned them, so they cannot fire it until they leave.
  function copy(b: Ball, r: number, spread: number): Ball {
    const a = Math.atan2(b.vy, b.vx) + (random() * 2 - 1) * spread, s = Math.max(60, Math.hypot(b.vx, b.vy));
    return { id: nextId++, x: b.x, y: b.y, vx: s * Math.cos(a), vy: s * Math.sin(a), r, color: b.color, inside: b.inside };
  }

  function fire(trigger: Trigger, b: Ball, born: Ball[], removed: Set<Ball>) {
    const free = p.maxBalls - balls.length - born.length + removed.size;
    const extra = multiply[trigger.action];
    if (extra !== undefined) for (let i = 0; i < Math.min(extra, free); i++) born.push(copy(b, b.r, 0.9));
    else if (trigger.action === 'remove') removed.add(b);
    else if (trigger.action === 'split') {
      const r = b.r * SPLIT_SCALE;
      // Split needs one free slot; otherwise the original stays untouched.
      if (r >= MIN_RADIUS && free >= 1) { b.r = r; born.push(copy(b, r, 0.7)); }
    } else if (trigger.action === 'color') b.color++;
    else if (trigger.action === 'speed') { b.vx *= 1.3; b.vy *= 1.3; limit(b); }
  }

  function step() {
    if (world.finished) return;
    world.tick++;
    for (let s = 0; s < substeps; s++) {
      for (const arc of arcs) arc.angle = wrap(arc.angle + arc.speed * dt);
      for (const b of balls) {
        b.vy += p.gravity * dt;
        limit(b);
        b.x += b.vx * dt; b.y += b.vy * dt;
        for (let pass = 0; pass < 2; pass++) for (const arc of arcs) collide(b, arc, gap, b.r + p.thickness / 2, response);
        const wall = p.arena - b.r, d = Math.hypot(b.x, b.y);
        if (d > wall) {
          const nx = b.x / d, ny = b.y / d, out = b.vx * nx + b.vy * ny;
          b.x = nx * wall; b.y = ny * wall;
          if (out > 0) {
            const impulse = (1 + p.bounce) * out + p.boost;
            b.vx -= impulse * nx;
            b.vy -= impulse * ny;
            limit(b);
          }
        }
      }
    }
    // Triggers resolve once per tick in a stable order: ball index, then trigger index.
    const born: Ball[] = [], removed = new Set<Ball>();
    for (const b of balls) {
      for (const [i, t] of triggers.entries()) {
        const bit = 1 << i;
        const inside = (b.x - t.x) ** 2 + (b.y - t.y) ** 2 < p.triggerRadius ** 2;
        if (!inside) { b.inside &= ~bit; continue; }
        if (b.inside & bit) continue;
        b.inside |= bit;
        if (world.tick < t.readyAt || removed.has(b)) continue;
        t.readyAt = world.tick + cooldownTicks;
        t.firedAt = world.tick;
        world.fired++;
        fire(t, b, born, removed);
      }
    }
    if (removed.size) for (let i = balls.length - 1; i >= 0; i--) if (removed.has(balls[i]!)) balls.splice(i, 1);
    balls.push(...born);
    world.peak = Math.max(world.peak, balls.length);
    if (balls.length === 0) world.finished = true;
  }

  return world;
}
