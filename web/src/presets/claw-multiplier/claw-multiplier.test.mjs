import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { clawArmGeometry, createWorld } from './physics.ts';

const preset = presets.find((p) => p.id === 'claw-multiplier');
const base = defaults(preset.schema);

test('defaults are valid, deterministic across seeds, and claws are staggered in timing', () => {
  assert.ok(preset);
  assert.equal(preset.passSound, true);
  assert.equal(preset.endless(base), true);
  assert.equal(preset.validate(base), null);

  const a = createWorld(base, 42017);
  const b = createWorld(base, 42017);
  assert.notEqual(a.claws[0].phase, a.claws[1].phase, 'left and right claws are staggered in phase');

  for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
    a.step();
    b.step();
    assert.ok(Math.abs(a.claws[0].phase - a.claws[1].phase) > 0.1, 'staggered claws never close simultaneously');
  }
  assert.deepEqual(a.balls, b.balls);
  assert.equal(a.snaps, b.snaps);
  assert.ok(a.snaps > 0, 'at least one claw closure multiplies balls');
  assert.ok(a.balls.length > base.balls, 'balls multiply without auto-spawn');
});

test('upper jaws spin clockwise (+omega) and lower jaws spin counterclockwise (-omega) through 360°', () => {
  const world = createWorld({ ...base, spinSpeed: 180 }, 42017);
  const [left] = world.claws;
  const segs = clawArmGeometry(left, { ...base, spinSpeed: 180 }, Math.PI);
  const upper = segs.find((s) => s.jaw === -1);
  const lower = segs.find((s) => s.jaw === 1);
  assert.ok(upper.omega > 0, 'upper jaw spins clockwise (+y-down)');
  assert.ok(lower.omega < 0, 'lower jaw spins counterclockwise (+y-down)');

  const startPhase = left.phase;
  for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) world.step();
  assert.ok(Math.abs(left.phase - startPhase) < 1e-4, 'full 360° cycle in 2 seconds at 180°/s');
});

test('no balls escape the circular arena boundary', () => {
  const world = createWorld({ ...base, multiplier: 6, balls: 4, maxBalls: 220 }, 17);
  const limit = base.arena - base.radius + 1e-6;
  for (let i = 0; i < 8 * TICKS_PER_SECOND; i++) {
    world.step();
    for (const ball of world.balls) {
      assert.ok(Math.hypot(ball.x, ball.y) <= limit, `ball stayed inside arena at tick ${world.tick}`);
    }
  }
});

test('multiplier setting controls how many balls are produced on closure and respects maxBalls', () => {
  const quiet = { ...base, gravity: 0, speed: 0, spinSpeed: 180, balls: 1, multiplier: 5, maxBalls: 20, colorMode: 'cycle' };
  const world = createWorld(quiet, 7);
  const [leftClaw] = world.claws;
  Object.assign(world.balls[0], {
    x: leftClaw.hx + quiet.clawLength * 0.5,
    y: 0,
    vx: 0,
    vy: 0,
    color: 0,
  });

  while (world.snaps === 0 && world.tick < TICKS_PER_SECOND) world.step();
  assert.equal(world.snaps, 1);
  assert.equal(world.balls.length, 5);
  assert.ok(world.balls.every((b) => b.color === 1), 'color shifts when colorMode=cycle');
  assert.equal(world.drainEvents().length, 1);

  const capped = createWorld({ ...quiet, multiplier: 8, maxBalls: 4 }, 7);
  Object.assign(capped.balls[0], {
    x: capped.claws[0].hx + quiet.clawLength * 0.5,
    y: 0,
    vx: 0,
    vy: 0,
  });
  while (capped.snaps === 0 && capped.tick < TICKS_PER_SECOND) capped.step();
  assert.equal(capped.balls.length, 4);
});

test('onLimit=stop leaves count and color unchanged once budget is full', () => {
  const full = { ...base, gravity: 0, speed: 0, spinSpeed: 180, balls: 4, maxBalls: 4, onLimit: 'stop', colorMode: 'cycle' };
  const world = createWorld(full, 3);
  const [leftClaw] = world.claws;
  for (let i = 0; i < world.balls.length; i++) {
    Object.assign(world.balls[i], {
      x: leftClaw.hx + full.clawLength * 0.45 + i * 3,
      y: (i - 1.5) * 4,
      vx: 0,
      vy: 0,
      color: 2,
    });
  }
  for (let i = 0; i < TICKS_PER_SECOND; i++) world.step();
  assert.equal(world.balls.length, 4);
  assert.equal(world.snaps, 0);
  assert.ok(world.balls.every((b) => b.color === 2));
});

test('validate rejects overlapping claws or oversized balls', () => {
  assert.match(preset.validate({ ...base, arena: 200, clawLength: 180 }) || '', /перекрывают/);
  assert.match(preset.validate({ ...base, clawLength: 70, radius: 20 }) || '', /велики/);
  assert.equal(preset.validate({ ...base, balls: 12, maxBalls: 20, onLimit: 'stop' }), null);
  assert.match(preset.validate({ ...base, balls: 24, maxBalls: 20 }) || '', /больше/);
});
