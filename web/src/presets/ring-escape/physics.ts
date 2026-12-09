import { STEP } from '../../simulation/clock.ts';
import type { SimEvent } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { contactRadius, PASS_MARGIN, ringLayout } from './schema.ts';
import type { RingParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
export const TRAIL_LIMIT = 42;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type Ring = { radius: number; angle: number; speed: number; cleared: boolean; removedAt: number | null };
type Point = { x: number; y: number };
export type Ball = Point & { vx: number; vy: number; passages: number[]; trail: Point[] };

function limit(ball: { vx: number; vy: number }, cap: number) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > cap) { ball.vx *= cap / speed; ball.vy *= cap / speed; }
}

export function collide(ball: Point & { vx: number; vy: number }, ring: Pick<Ring, 'radius' | 'angle' | 'speed'>, gap: number, thickness: number, p: Pick<RingParameters, 'bounce' | 'boost' | 'cap'>) {
  const distance = Math.hypot(ball.x, ball.y);
  if (Math.abs(distance - ring.radius) >= thickness) return;

  const angle = Math.atan2(ball.y, ball.x);
  const delta = wrap(angle - ring.angle);
  const nearest = Math.abs(delta) >= gap ? angle : ring.angle + (delta >= 0 ? gap : -gap);
  const x = Math.cos(nearest) * ring.radius, y = Math.sin(nearest) * ring.radius;
  const dx = ball.x - x, dy = ball.y - y;
  const separation = Math.hypot(dx, dy);
  if (separation >= thickness) return;

  // Exact coincidence can only occur at an endpoint after a neighboring projection.
  const side = distance < ring.radius ? -1 : 1;
  const nx = separation > 1e-9 ? dx / separation : side * Math.cos(nearest);
  const ny = separation > 1e-9 ? dy / separation : side * Math.sin(nearest);
  ball.x = x + nx * (thickness + 1e-5);
  ball.y = y + ny * (thickness + 1e-5);
  const approach = (ball.vx + y * ring.speed) * nx + (ball.vy - x * ring.speed) * ny;
  if (approach < 0) {
    const impulse = -(1 + p.bounce) * approach + p.boost;
    ball.vx += nx * impulse;
    ball.vy += ny * impulse;
    limit(ball, p.cap);
  }
}

export function createWorld(p: RingParameters, seed: number) {
  const random = seededRandom(seed);
  const spread = seededRandom(seed ^ 0x9e3779b9);
  const layout = ringLayout(p);
  const rings: Ring[] = Array.from({ length: p.count }, (_, i) => {
    const fraction = i / Math.max(1, p.count - 1);
    const scale = p.spinProfile === 'innerFast' ? p.spinRatio ** -fraction
      : p.spinProfile === 'outerFast' ? p.spinRatio ** (fraction - 1)
      : 1;
    const jitter = p.spinProfile === 'uniform' ? (spread() * 2 - 1) * p.spread : 0;
    return {
      radius: p.inner + layout.pitch * i,
      angle: (p.phase + p.offset * i) * DEG,
      speed: (p.spin * scale + p.spinDelta * fraction + jitter) * DEG * (p.direction === 'alternate' && i % 2 ? -1 : 1),
      cleared: false, removedAt: null,
    };
  });
  const thickness = contactRadius({ radius: p.radius, thickness: layout.thickness });
  const exitRadii = rings.map((ring, i) => {
    const fullExit = ring.radius + thickness;
    const next = rings[i + 1];
    // Leave room to register the passage before the ball hits the next solid face.
    return next ? Math.min(fullExit, next.radius - thickness - PASS_MARGIN) : fullExit;
  });
  const margin = Math.max(0, p.inner - thickness - Math.hypot(p.x, p.y) - (p.balls > 1 ? p.radius : 0));
  const ballSeed = seededRandom(seed ^ 0x517cc1b7);
  const spawnPhase = ballSeed() * TAU;
  const balls: Ball[] = Array.from({ length: p.balls }, (_, i) => {
    const angle = (random() - 0.5) * 0.32;
    const jitter = p.vx === 0 && p.vy === 0 ? ballSeed() * Math.min(2, margin * 0.25) : 0;
    const jitterAngle = ballSeed() * TAU;
    const spawn = spawnPhase + i * TAU / p.balls;
    const x = p.x + Math.cos(jitterAngle) * jitter + (p.balls > 1 ? Math.cos(spawn) * p.radius : 0);
    const y = p.y + Math.sin(jitterAngle) * jitter + (p.balls > 1 ? Math.sin(spawn) * p.radius : 0);
    const ball = { x, y, vx: p.vx * Math.cos(angle) - p.vy * Math.sin(angle), vy: p.vx * Math.sin(angle) + p.vy * Math.cos(angle), passages: rings.map(() => 0), trail: [{ x, y }] };
    limit(ball, p.cap);
    return ball;
  });
  const gap = p.gap * DEG / 2;
  const rimSpeed = Math.max(...rings.map((ring) => Math.abs(ring.speed * ring.radius)));
  // Even at the speed limit a microstep covers < 40% of the collision envelope.
  const substeps = Math.ceil((p.cap + rimSpeed) * STEP / (0.4 * thickness));
  const dt = STEP / substeps;
  const damping = Math.exp(-p.drag * dt);
  const events: SimEvent[] = [];
  const world = { rings, balls, wallWidth: layout.thickness, tick: 0, cleared: 0, finished: false, step, drainEvents: () => events.splice(0) };

  function step() {
    if (world.finished) return;
    world.tick++;
    for (let s = 0; s < substeps && !world.finished; s++) {
      for (const ring of rings) if (ring.removedAt === null) ring.angle = wrap(ring.angle + ring.speed * dt);
      for (const ball of balls) {
        ball.vx = (ball.vx + p.gx * dt) * damping;
        ball.vy = (ball.vy + p.gy * dt) * damping;
        limit(ball, p.cap);
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        // Recheck the adjacent band: projection from one wall can overlap another.
        for (let pass = 0; pass < 2; pass++) {
          for (const ring of rings) if (ring.removedAt === null) collide(ball, ring, gap, thickness, p);
        }
        const distance = Math.hypot(ball.x, ball.y);
        for (let i = 0; i < rings.length; i++) {
          const ring = rings[i]!;
          if (ring.removedAt !== null) continue;
          if (distance < ring.radius) ball.passages[i] = 0;
          else if (ball.passages[i] === 0 && Math.abs(wrap(Math.atan2(ball.y, ball.x) - ring.angle)) <= gap) ball.passages[i] = 1;
          if (distance <= exitRadii[i]! || ball.passages[i] === 2) continue;
          const passed = ball.passages[i] === 1;
          ball.passages[i] = 2;
          if (!passed) continue;
          if (!ring.cleared) {
            ring.cleared = true;
            world.cleared++;
            events.push({ kind: 'ring-pass', cleared: world.cleared, total: rings.length });
            if (p.outcome !== 'keep') ring.removedAt = world.tick;
            if (p.direction === 'reverse') for (const other of rings) other.speed = -other.speed;
          }
          if (i === rings.length - 1) world.finished = true;
        }
        if (world.finished) break;
      }
    }
    for (const ball of balls) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > TRAIL_LIMIT) ball.trail.shift();
    }
  }

  return world;
}
