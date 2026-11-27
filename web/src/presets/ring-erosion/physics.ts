import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { seededRandom } from '../../simulation/seed.ts';
import type { ErosionParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
export const TRAIL_LIMIT = 120;
export const ARENA_MARGIN = 16;

type Point = { x: number; y: number };
export type Mover = Point & { vx: number; vy: number; trail: Point[] };

export function createWorld(p: ErosionParameters, seed: number) {
  const random = seededRandom(seed);
  const spacing = p.count > 1 ? (p.outer - p.inner) / (p.count - 1) : 0;
  const rings = Array.from({ length: p.count }, (_, i) => ({
    radius: p.inner + spacing * i,
    speed: p.spin * DEG * (p.direction === 'alternate' && i % 2 ? -1 : 1),
  }));
  const total = p.count * p.segments;
  const strength = new Float32Array(total).fill(p.strength);
  // Tick of the last hit, for delayed regeneration and the "one hit per object per tick" rule.
  const hitAt = new Int32Array(total).fill(-1);
  const hitBy = new Int32Array(total).fill(-1);
  const damaged = new Set<number>();
  const segmentAngle = TAU / p.segments;
  const wall = p.outer + ARENA_MARGIN - p.size;
  const movers: Mover[] = Array.from({ length: p.movers }, () => {
    const a = random() * TAU, d = Math.sqrt(random()) * wall * 0.9, h = random() * TAU;
    const x = d * Math.cos(a), y = d * Math.sin(a);
    return { x, y, vx: p.speed * Math.cos(h), vy: p.speed * Math.sin(h), trail: [{ x, y }] };
  });
  const substeps = Math.max(1, Math.ceil(p.speed * STEP / (0.5 * p.damage)));
  const dt = STEP / substeps;
  const reach = p.damage + p.thickness / 2;
  const world = { rings, movers, strength, segments: p.segments, tick: 0, alive: total, total, finished: false, ringAngle, step };

  function ringAngle(i: number, tick: number) { return rings[i]!.speed * tick * STEP; }

  function erode(m: Mover, moverId: number) {
    const d = Math.hypot(m.x, m.y);
    // Uniform spacing lets us pick candidate rings by index instead of scanning all of them.
    const lo = spacing ? Math.max(0, Math.ceil((d - reach - p.inner) / spacing)) : 0;
    const hi = spacing ? Math.min(p.count - 1, Math.floor((d + reach - p.inner) / spacing)) : 0;
    const global = Math.atan2(m.y, m.x);
    for (let i = lo; i <= hi; i++) {
      const r = rings[i]!.radius;
      const radial = Math.abs(d - r);
      if (radial > reach) continue;
      // Chord half-angle of the damage disc on this ring; ≥ π means the whole ring.
      const half = r <= 1e-6 || reach + d >= r && d <= reach - r ? Math.PI : Math.min(Math.PI, Math.acos(Math.min(1, Math.max(-1, (d * d + r * r - reach * reach) / (2 * d * r)))));
      const local = global - ringAngle(i, world.tick);
      const from = Math.floor((local - half) / segmentAngle), to = Math.floor((local + half) / segmentAngle);
      for (let k = from; k <= Math.min(to, from + p.segments - 1); k++) {
        const cell = i * p.segments + ((k % p.segments) + p.segments) % p.segments;
        if (strength[cell]! <= 0 || hitAt[cell] === world.tick && hitBy[cell] === moverId) continue;
        hitAt[cell] = world.tick; hitBy[cell] = moverId;
        strength[cell] = Math.max(0, strength[cell]! - 1);
        if (strength[cell] === 0) world.alive--;
        if (p.regen !== 'none') damaged.add(cell);
      }
    }
  }

  function regenerate() {
    for (const cell of damaged) {
      const before = strength[cell]!;
      if (p.regen === 'delay') {
        if ((world.tick - hitAt[cell]!) < p.regenDelay * TICKS_PER_SECOND) continue;
        strength[cell] = p.strength;
      } else strength[cell] = Math.min(p.strength, before + p.regenRate * STEP);
      if (before === 0 && strength[cell]! > 0) world.alive++;
      if (strength[cell] === p.strength) damaged.delete(cell);
    }
  }

  function step() {
    if (world.finished) return;
    world.tick++;
    for (let s = 0; s < substeps; s++) {
      for (const [id, m] of movers.entries()) {
        m.x += m.vx * dt; m.y += m.vy * dt;
        const d = Math.hypot(m.x, m.y);
        if (d > wall) {
          const nx = m.x / d, ny = m.y / d, out = m.vx * nx + m.vy * ny;
          m.x = nx * wall; m.y = ny * wall;
          if (out > 0) { m.vx -= 2 * out * nx; m.vy -= 2 * out * ny; }
        }
        erode(m, id);
      }
    }
    if (p.regen !== 'none') regenerate();
    if (p.regen === 'none' && world.alive === 0) world.finished = true;
    for (const m of movers) {
      m.trail.push({ x: m.x, y: m.y });
      if (m.trail.length > TRAIL_LIMIT) m.trail.shift();
    }
  }

  return world;
}
