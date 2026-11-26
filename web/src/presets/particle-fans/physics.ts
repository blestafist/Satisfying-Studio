import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { SPAWN_ANGLE_JITTER, SPAWN_MIN_RADIUS, schema } from './schema.ts';
import type { FanParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const TRAIL_INTERVAL = 2;
const TRAIL_LIMIT = Math.ceil(schema.trailFade.max * TICKS_PER_SECOND / TRAIL_INTERVAL) + 1;

type Point = { x: number; y: number };
type RayHit = Point & { tick: number; fromX: number; fromY: number; toX: number; toY: number };
type Ray = { offset: number; dx: number; dy: number; length: number; hit: RayHit | null };
type Ball = Point & {
  id: number; vx: number; vy: number; angle: number; rays: Ray[]; eliminatedAt: number | null;
  trail: (Point & { tick: number })[];
};
export type RoundResult = { kind: 'winner'; ballId: number } | { kind: 'draw' } | { kind: 'timeout' };

export function createWorld(p: FanParameters, seed: number) {
  const random = seededRandom(seed);
  const phase = random() * TAU;
  const sector = TAU / p.balls;
  const aperture = p.aperture * DEG;
  const turn = p.spin * DEG;
  const radius = p.radius;
  const arenaRadius = p.arenaRadius;
  const wall = arenaRadius - radius;
  const maxLength = p.length || 2 * arenaRadius;
  const limitTick = p.roundSeconds * TICKS_PER_SECOND;
  // shortcut: bounded half-radius samples catch fast crossings, not exact grazing; use swept contacts if precision needs increase.
  const substeps = Math.max(1, Math.ceil((2 * p.speed + Math.min(maxLength, 2 * arenaRadius) * turn) * STEP / (radius * 0.5)));
  const dt = STEP / substeps;
  const balls: Ball[] = Array.from({ length: p.balls }, (_, id) => {
    const radial = phase + (id + (random() * 2 - 1) * SPAWN_ANGLE_JITTER) * sector;
    const distance = p.spread * (SPAWN_MIN_RADIUS + (1 - SPAWN_MIN_RADIUS) * random());
    const heading = radial + (id % 2 ? -1 : 1) * (0.55 + 1.2 * random());
    const x = p.x + Math.cos(radial) * distance;
    const y = p.y + Math.sin(radial) * distance;
    const outward = radial + (random() - 0.5) * 0.2;
    const angle = p.direction === 'heading' ? heading : outward;
    const rays = Array.from({ length: p.rays }, (_, i) => ({
      offset: p.rays === 1 ? 0 : aperture * (i / (p.aperture === 360 ? p.rays : p.rays - 1) - 0.5),
      dx: 0, dy: 0, length: 0, hit: null,
    }));
    return { id, x, y, vx: p.speed * Math.cos(heading), vy: p.speed * Math.sin(heading), angle, rays, eliminatedAt: null, trail: [{ x, y, tick: 0 }] };
  });
  const world = { balls, tick: 0, remaining: balls.length, result: null as RoundResult | null, step };
  const pending = new Map<Ray, RayHit>();
  for (const ball of balls) updateRays(ball);

  function updateRays(ball: Ball) {
    for (const ray of ball.rays) {
      if (ray.hit) continue;
      ray.dx = Math.cos(ball.angle + ray.offset);
      ray.dy = Math.sin(ball.angle + ray.offset);
      const projection = ball.x * ray.dx + ball.y * ray.dy;
      const edge = Math.sqrt(projection ** 2 + arenaRadius ** 2 - ball.x ** 2 - ball.y ** 2) - projection;
      ray.length = Math.min(maxLength, edge);
    }
  }

  function move(ball: Ball) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x ** 2 + ball.y ** 2 >= wall ** 2) {
      const distance = Math.hypot(ball.x, ball.y);
      const nx = ball.x / distance, ny = ball.y / distance;
      const outward = ball.vx * nx + ball.vy * ny;
      ball.x = wall * nx;
      ball.y = wall * ny;
      if (outward > 0) {
        ball.vx -= 2 * outward * nx;
        ball.vy -= 2 * outward * ny;
      }
    }
    if (p.direction === 'heading') {
      if (ball.vx || ball.vy) {
        const diff = Math.atan2(ball.vy, ball.vx) - ball.angle;
        const shortest = Math.atan2(Math.sin(diff), Math.cos(diff));
        ball.angle += Math.max(-turn * dt, Math.min(turn * dt, shortest));
      }
    } else {
      const sign = p.direction === 'counterclockwise' || (p.direction === 'alternate' && ball.id % 2) ? -1 : 1;
      ball.angle += sign * turn * dt;
    }
    updateRays(ball);
  }

  function markHits(tick: number) {
    for (const owner of balls) {
      if (owner.eliminatedAt !== null) continue;
      for (const ray of owner.rays) {
        if (ray.hit || pending.has(ray)) continue;
        for (const visitor of balls) {
          if (visitor === owner || visitor.eliminatedAt !== null) continue;
          const x = visitor.x - owner.x, y = visitor.y - owner.y;
          const along = Math.max(0, Math.min(ray.length, x * ray.dx + y * ray.dy));
          const dx = ray.dx * along, dy = ray.dy * along;
          if ((x - dx) ** 2 + (y - dy) ** 2 > radius ** 2) continue;
          // Record the first contact only. The owner remains an attacker through the last substep.
          pending.set(ray, { tick, x: owner.x + dx, y: owner.y + dy, fromX: owner.x, fromY: owner.y,
            toX: owner.x + ray.dx * ray.length, toY: owner.y + ray.dy * ray.length });
          break;
        }
      }
    }
  }

  function step() {
    if (world.result) return;
    const tick = ++world.tick;
    if (tick === 1) {
      for (const ball of balls) updateRays(ball);
      markHits(tick);
    }
    for (let i = 0; i < substeps; i++) {
      for (const ball of balls) if (ball.eliminatedAt === null) move(ball);
      markHits(tick);
    }
    if (pending.size) {
      for (const [ray, hit] of pending) ray.hit = hit;
      for (const ball of balls) {
        if (ball.eliminatedAt === null && ball.rays.every((ray) => ray.hit)) {
          ball.eliminatedAt = tick;
          world.remaining--;
        }
      }
      pending.clear();
    }
    if (world.remaining === 0) world.result = { kind: 'draw' };
    else if (world.remaining === 1) world.result = { kind: 'winner', ballId: balls.find((ball) => ball.eliminatedAt === null)!.id };
    else if (tick === limitTick) world.result = { kind: 'timeout' };

    for (const ball of balls) {
      if (ball.eliminatedAt !== null && ball.eliminatedAt !== tick) continue;
      if (tick % TRAIL_INTERVAL !== 0 && ball.eliminatedAt === null && !world.result) continue;
      ball.trail.push({ x: ball.x, y: ball.y, tick });
      if (ball.trail.length > TRAIL_LIMIT) ball.trail.shift();
    }
  }

  return world;
}
