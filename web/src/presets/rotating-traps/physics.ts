import { STEP } from '../../simulation/clock.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { MAX_SURFACE_SPEED, SPIN_SPREAD } from './schema.ts';
import type { TrapParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const GOLDEN = 137.508 * DEG;
export const TRAIL_LIMIT = 40;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

type Point = { x: number; y: number };
export type Ball = Point & { vx: number; vy: number; inside: boolean[]; trail: Point[] };
export type TrapState = Point & { vx: number; vy: number; r: number; rdot: number; angle: number; spin: number };

export function createWorld(p: TrapParameters, seed: number) {
  const spinRandom = seededRandom(seed ^ 0x9e3779b9);
  const spawnRandom = seededRandom(seed);
  const contact = p.radius + p.thickness / 2;
  const gap = p.gap * DEG / 2;
  const wall = p.arena - p.radius;
  const orbitSpeed = p.orbitSpeed * DEG;
  const pulseOmega = TAU * p.pulseRate;
  const traps = Array.from({ length: p.count }, (_, i) => ({
    orbitAngle: i * TAU / p.count - Math.PI / 2,
    phase: p.phase * DEG + i * GOLDEN,
    pulsePhase: i * TAU / p.count,
    spin: p.spin * DEG * (p.direction === 'alternate' && i % 2 ? -1 : 1)
      * (p.spinMode === 'spread' ? 1 + SPIN_SPREAD * (spinRandom() * 2 - 1) : 1),
  }));

  // Geometry is a pure function of time, so preview, export and physics agree on every frame.
  function trapAt(i: number, time: number): TrapState {
    const trap = traps[i]!;
    const o = trap.orbitAngle + orbitSpeed * time;
    const w = pulseOmega * time + trap.pulsePhase;
    return {
      x: p.orbit * Math.cos(o), y: p.orbit * Math.sin(o),
      vx: -p.orbit * orbitSpeed * Math.sin(o), vy: p.orbit * orbitSpeed * Math.cos(o),
      r: p.trapRadius * (1 + p.pulse * Math.sin(w)), rdot: p.trapRadius * p.pulse * pulseOmega * Math.cos(w),
      angle: wrap(trap.phase + trap.spin * time), spin: trap.spin,
    };
  }

  const start = traps.map((_, i) => trapAt(i, 0));
  const clear = (x: number, y: number) => start.every((t) => Math.abs(Math.hypot(x - t.x, y - t.y) - t.r) > contact + 2);
  const balls: Ball[] = Array.from({ length: p.balls }, (_, i) => {
    let x = 0, y = 0, found = false;
    for (let attempt = 0; attempt < 200 && !found; attempt++) {
      const a = spawnRandom() * TAU, d = Math.sqrt(spawnRandom()) * (wall - 1);
      x = d * Math.cos(a); y = d * Math.sin(a);
      found = clear(x, y);
    }
    if (!found) {
      // validate() leaves at least a ball diameter between every trap and the arena wall.
      const a = i * TAU / p.balls;
      x = (wall - 1) * Math.cos(a); y = (wall - 1) * Math.sin(a);
    }
    const heading = spawnRandom() * TAU;
    return {
      x, y, vx: p.speed * Math.cos(heading), vy: p.speed * Math.sin(heading), trail: [{ x, y }],
      inside: start.map((t) => Math.hypot(x - t.x, y - t.y) < t.r),
    };
  });

  const substeps = Math.ceil((p.cap + MAX_SURFACE_SPEED) * STEP / (0.4 * contact));
  const dt = STEP / substeps;
  const world = { balls, tick: 0, time: 0, passes: 0, inside: balls.reduce((n, b) => n + +b.inside.some(Boolean), 0), trapAt, step };

  function limit(ball: Ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > p.cap) { ball.vx *= p.cap / speed; ball.vy *= p.cap / speed; }
  }

  function collide(ball: Ball, t: TrapState) {
    const rx = ball.x - t.x, ry = ball.y - t.y;
    const distance = Math.hypot(rx, ry);
    if (Math.abs(distance - t.r) >= contact) return;
    const angle = Math.atan2(ry, rx);
    const delta = wrap(angle - t.angle);
    const nearest = Math.abs(delta) >= gap ? angle : t.angle + (delta >= 0 ? gap : -gap);
    const cx = Math.cos(nearest), cy = Math.sin(nearest);
    const px = cx * t.r, py = cy * t.r;
    const dx = rx - px, dy = ry - py;
    const separation = Math.hypot(dx, dy);
    if (separation >= contact) return;
    const side = distance < t.r ? -1 : 1;
    const nx = separation > 1e-9 ? dx / separation : side * cx;
    const ny = separation > 1e-9 ? dy / separation : side * cy;
    ball.x = t.x + px + nx * (contact + 1e-5);
    ball.y = t.y + py + ny * (contact + 1e-5);
    // Local surface velocity: orbit + rotation + breathing.
    const sx = t.vx - t.spin * py + t.rdot * cx, sy = t.vy + t.spin * px + t.rdot * cy;
    const relX = ball.vx - sx, relY = ball.vy - sy;
    const approach = relX * nx + relY * ny;
    if (approach >= 0) return;
    const tx = relX - approach * nx, ty = relY - approach * ny;
    ball.vx = sx + tx * (1 - p.friction) - p.bounce * approach * nx;
    ball.vy = sy + ty * (1 - p.friction) - p.bounce * approach * ny;
    limit(ball);
  }

  function step() {
    world.tick++;
    for (let s = 0; s < substeps; s++) {
      world.time += dt;
      const states = traps.map((_, i) => trapAt(i, world.time));
      for (const ball of balls) {
        ball.vy += p.gravity * dt;
        limit(ball);
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        for (let pass = 0; pass < 2; pass++) for (const t of states) collide(ball, t);
        const distance = Math.hypot(ball.x, ball.y);
        if (distance > wall) {
          const nx = ball.x / distance, ny = ball.y / distance;
          ball.x = nx * wall; ball.y = ny * wall;
          const outward = ball.vx * nx + ball.vy * ny;
          if (outward > 0) { ball.vx -= (1 + p.bounce) * outward * nx; ball.vy -= (1 + p.bounce) * outward * ny; }
        }
        for (const [i, t] of states.entries()) {
          // Hysteresis: the state flips only after the ball fully clears the band, so edge jitter is not a transit.
          const d = Math.hypot(ball.x - t.x, ball.y - t.y);
          const next = d < t.r - contact ? true : d > t.r + contact ? false : ball.inside[i]!;
          if (next !== ball.inside[i]) { ball.inside[i] = next; world.passes++; }
        }
      }
    }
    world.inside = balls.reduce((n, b) => n + +b.inside.some(Boolean), 0);
    for (const ball of balls) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > TRAIL_LIMIT) ball.trail.shift();
    }
  }

  return world;
}
