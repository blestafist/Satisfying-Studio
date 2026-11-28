import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import type { SimEvent } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { maxBallRadius, schema } from './schema.ts';
import type { TubeParameters } from './schema.ts';

export const TAU = Math.PI * 2;
const TRAIL_MAX_TICKS = schema.trail.max * TICKS_PER_SECOND;
const IMPACT_SPEED_THRESHOLD = 25;
const IMPACT_COOLDOWN_TICKS = 6;

export type TrailSample = { x: number; y: number; r: number; tick: number };

export function createWorld(p: TubeParameters, seed: number) {
  const random = seededRandom(seed);
  const maxR = maxBallRadius(p);
  const side = random() < 0.5 ? -1 : 1;
  const heading = (0.18 + random() * 0.48) * side;
  const ball = {
    x: side * Math.min(26, p.arena * 0.12) * (0.5 + random() * 0.7),
    y: -p.arena * (0.28 + random() * 0.12),
    vx: p.speed * Math.sin(heading),
    vy: -p.speed * Math.cos(heading) * 0.25,
    r: p.radius,
  };
  const trail: TrailSample[] = [{ x: ball.x, y: ball.y, r: ball.r, tick: 0 }];
  const events: SimEvent[] = [];
  const substeps = Math.max(4, Math.ceil((p.cap + Math.abs(p.gravity) * STEP) * STEP / Math.max(2, p.radius * 0.35)));
  const dt = STEP / substeps;
  const slideRatio = p.slide / 100;
  let slideArc = 0;
  const world = { ball, trail, tick: 0, bounces: 0, lastBounceTick: 0, maxR, finished: false, step, drainEvents: () => events.splice(0) };

  function limit() {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > p.cap) { ball.vx *= p.cap / speed; ball.vy *= p.cap / speed; }
  }

  function recordRimEvent(nx: number, ny: number) {
    world.lastBounceTick = world.tick;
    world.bounces++;
    if (p.growth > 0) {
      ball.r = Math.min(maxR, ball.r + p.growth);
      const nextWall = Math.max(0, maxR - ball.r);
      ball.x = nx * nextWall;
      ball.y = ny * nextWall;
      if (ball.r >= maxR - 0.01) world.finished = true;
    }
    events.push({ kind: 'ring-pass', cleared: world.bounces, total: 0 });
  }

  function step() {
    if (world.finished) return;
    world.tick++;

    for (let s = 0; s < substeps; s++) {
      ball.vy += p.gravity * dt;
      limit();
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      const wall = Math.max(0, maxR - ball.r);
      const dist = Math.hypot(ball.x, ball.y);
      if (dist >= wall) {
        const nx = dist > 1e-9 ? ball.x / dist : 0;
        const ny = dist > 1e-9 ? ball.y / dist : 1;
        ball.x = nx * wall;
        ball.y = ny * wall;
        const outward = ball.vx * nx + ball.vy * ny;
        if (outward > 0) {
          const isImpact = outward >= IMPACT_SPEED_THRESHOLD && world.tick - world.lastBounceTick >= IMPACT_COOLDOWN_TICKS;
          const tx = ball.vx - outward * nx, ty = ball.vy - outward * ny;
          const tSpeed = Math.hypot(tx, ty);
          const ux = tSpeed > 1e-6 ? tx / tSpeed : -ny * side;
          const uy = tSpeed > 1e-6 ? ty / tSpeed : nx * side;
          const restitution = p.bounce * (1 - slideRatio);
          const normalImpulse = restitution * outward + (isImpact ? (1 - slideRatio) * p.boost : 0);
          const tangentGain = isImpact ? slideRatio * (0.85 * outward + p.boost) : 0;
          const glideSpeed = tSpeed * (1 - p.friction) + tangentGain;
          ball.vx = ux * glideSpeed - normalImpulse * nx;
          ball.vy = uy * glideSpeed - normalImpulse * ny;
          limit();

          if (isImpact) {
            slideArc = 0;
            recordRimEvent(nx, ny);
            if (world.finished) break;
          } else if (slideRatio > 0.25 && wall > 1) {
            slideArc += (glideSpeed * dt) / wall;
            if (slideArc >= Math.PI && world.tick - world.lastBounceTick >= IMPACT_COOLDOWN_TICKS) {
              slideArc = 0;
              recordRimEvent(nx, ny);
              if (world.finished) break;
            }
          }
        }
      } else {
        slideArc = 0;
      }
    }

    const prevSample = trail[trail.length - 1]!;
    const sampleDist = Math.hypot(ball.x - prevSample.x, ball.y - prevSample.y);
    const minSample = Math.max(2.5, ball.r * 0.25);
    if (sampleDist >= minSample || world.lastBounceTick === world.tick) {
      const maxStep = Math.max(4, ball.r * 0.45);
      const segments = Math.min(4, Math.max(1, Math.ceil(sampleDist / maxStep)));
      for (let k = 1; k <= segments; k++) {
        const f = k / segments;
        trail.push({
          x: prevSample.x + (ball.x - prevSample.x) * f,
          y: prevSample.y + (ball.y - prevSample.y) * f,
          r: prevSample.r + (ball.r - prevSample.r) * f,
          tick: world.tick,
        });
      }
    }
    const cutoff = world.tick - TRAIL_MAX_TICKS;
    while (trail.length > 1 && trail[0]!.tick < cutoff) trail.shift();
  }

  return world;
}
