import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { SPAWN_ANGLE_JITTER, SPAWN_MIN_RADIUS, schema } from './schema.ts';
import type { FanParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const TRAIL_INTERVAL = 2;
const TRAIL_LIMIT = Math.ceil(schema.trailFade.max * TICKS_PER_SECOND / TRAIL_INTERVAL) + 1;

type Point = { x: number; y: number };
type Cut = Point & { tick: number };
type Thread = { anchor: Readonly<Point>; cut: Cut | null };
type Ball = Point & {
  id: number; vx: number; vy: number; threads: Thread[]; eliminatedAt: number | null;
  trail: (Point & { tick: number })[];
};
export type RoundResult = { kind: 'winner'; ballId: number } | { kind: 'draw' } | { kind: 'timeout' };

export function createWorld(p: FanParameters, seed: number) {
  const random = seededRandom(seed);
  const phase = random() * TAU;
  const sweep = phase < Math.PI ? 1 : -1;
  const sector = TAU / p.balls;
  const anchorWidth = sector * p.anchorSpread / 100;
  const radius = p.radius;
  const arenaRadius = p.arenaRadius;
  const wall = arenaRadius - radius;
  const limitTick = p.roundSeconds * TICKS_PER_SECOND;
  // Only the owner end of the segment moves. Relative travel is bounded by the two ball speeds.
  const substeps = Math.max(1, Math.ceil(2 * p.speed * STEP / (radius * 0.5)));
  const dt = STEP / substeps;
  const balls: Ball[] = Array.from({ length: p.balls }, (_, id) => {
    const center = phase + id * sector;
    const radial = center + (random() * 2 - 1) * SPAWN_ANGLE_JITTER * sector;
    const distance = p.spread * (SPAWN_MIN_RADIUS + (1 - SPAWN_MIN_RADIUS) * random());
    // Send the balls around the arena in the same direction at first, rather than into a pile-up at the center.
    const heading = radial + Math.PI + sweep * (0.85 + 0.8 * random());
    const x = p.x + Math.cos(radial) * distance;
    const y = p.y + Math.sin(radial) * distance;
    const threads = Array.from({ length: p.threads }, (_, i) => {
      const angle = center + (p.threads === 1 ? 0 : anchorWidth * (i / (p.threads - 1) - 0.5));
      return { anchor: { x: arenaRadius * Math.cos(angle), y: arenaRadius * Math.sin(angle) }, cut: null };
    });
    return { id, x, y, vx: p.speed * Math.cos(heading), vy: p.speed * Math.sin(heading), threads, eliminatedAt: null, trail: [{ x, y, tick: 0 }] };
  });
  const world = { balls, tick: 0, remaining: balls.length, result: null as RoundResult | null, step };
  const pending = new Map<Thread, Cut>();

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
  }

  function markCuts(tick: number) {
    for (const owner of balls) {
      if (owner.eliminatedAt !== null) continue;
      for (const thread of owner.threads) {
        if (thread.cut || pending.has(thread)) continue;
        const dx = thread.anchor.x - owner.x, dy = thread.anchor.y - owner.y;
        const lengthSquared = dx * dx + dy * dy;
        for (const visitor of balls) {
          if (visitor === owner || visitor.eliminatedAt !== null) continue;
          const x = visitor.x - owner.x, y = visitor.y - owner.y;
          const along = Math.max(0, Math.min(1, (x * dx + y * dy) / lengthSquared));
          const cutX = dx * along, cutY = dy * along;
          if ((x - cutX) ** 2 + (y - cutY) ** 2 > radius ** 2) continue;
          // Record the first contact only. The owner remains an attacker through the last substep.
          pending.set(thread, { tick, x: owner.x + cutX, y: owner.y + cutY });
          break;
        }
      }
    }
  }

  function step() {
    if (world.result) return;
    const tick = ++world.tick;
    if (tick === 1) markCuts(tick);
    for (let i = 0; i < substeps; i++) {
      for (const ball of balls) if (ball.eliminatedAt === null) move(ball);
      markCuts(tick);
    }
    if (pending.size) {
      for (const [thread, cut] of pending) thread.cut = cut;
      for (const ball of balls) {
        if (ball.eliminatedAt === null && ball.threads.every((thread) => thread.cut)) {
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
