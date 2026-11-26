import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock, TICKS_PER_SECOND } from './clock.ts';
import { defaults } from './preset.ts';
import { presets } from './registry.ts';
import { parseSeed } from './seed.ts';
import { vary } from './variation.ts';
import { collide, createWorld } from '../presets/ring-escape/physics.ts';

const [preset] = presets;
const base = defaults(preset.schema);
const straight = { ...base, count: 1, phase: 0, spin: 0, spread: 0, gx: 0, gy: 0, vx: 400, vy: 0, bounce: 1 };

test('fixed steps give the same world at 30, 60 and 120 FPS; reset discards hidden time', () => {
  const snapshots = [30, 60, 120].map((fps) => {
    const world = createWorld(base, 42017);
    const clock = createClock();
    for (let i = 0; i <= fps * 2; i++) clock.frame(i / fps * 1000, 1, world.step);
    assert.equal(world.tick, 2 * TICKS_PER_SECOND);
    clock.reset();
    clock.frame(60_000, 1, world.step);
    assert.equal(world.tick, 2 * TICKS_PER_SECOND);
    clock.frame(120_000, 1, world.step);
    assert.equal(world.tick, 2 * TICKS_PER_SECOND + 8);
    return structuredClone({ balls: world.balls, rings: world.rings });
  });
  assert.deepEqual(snapshots[0], snapshots[1]);
  assert.deepEqual(snapshots[1], snapshots[2]);
  assert.notDeepEqual(createWorld(base, 1).balls, createWorld(base, 2).balls);
});

test('counts a complete outward traversal once, even when the ring stays active', () => {
  const world = createWorld({ ...straight, outcome: 'keep' }, 17);
  for (let i = 0; i < 60; i++) world.step();
  assert.equal(world.cleared, 1);
  assert.equal(world.finished, true);
  assert.equal(world.rings[0].removedAt, null);
  assert.ok(Math.hypot(world.balls[0].x, world.balls[0].y) > straight.inner + straight.radius + straight.thickness / 2);
  const remove = createWorld(straight, 17);
  for (let i = 0; i < 60; i++) remove.step();
  assert.equal(remove.rings[0].removedAt, remove.tick);
});

test('outer entry is not a pass; the solid band and moving cap bounce from both sides', () => {
  const world = createWorld(straight, 17);
  const ball = world.balls[0];
  Object.assign(ball, { x: 80, y: 0, vx: -400, vy: 0 });
  ball.passages[0] = 2;
  for (let i = 0; i < 14; i++) world.step();
  assert.equal(world.cleared, 0);
  assert.equal(ball.passages[0], 0);
  const ring = { radius: 40, angle: Math.PI, speed: 0 };
  for (const side of [-1, 1]) {
    Object.assign(ball, { x: 40 + 3 * side, y: 0, vx: -100 * side, vy: 0 });
    collide(ball, ring, 0.4, 4, straight);
    assert.ok(ball.vx * side > 0);
    assert.ok(Math.abs(ball.x - 40) >= 4);
  }
  Object.assign(ball, { x: 40, y: 1, vx: 0, vy: 0 });
  collide(ball, { ...ring, angle: -0.4, speed: 1.5 }, 0.4, 4, straight);
  assert.ok(ball.vy > 0);
});

test('maximum-speed microsteps prevent tunneling at minimum thickness', () => {
  const cfg = { ...straight, phase: 180, radius: 3, thickness: 2, cap: 1600, boost: 0 };
  assert.equal(preset.validate(cfg), null);
  const world = createWorld(cfg, 17);
  world.balls[0].vx = cfg.cap;
  world.balls[0].vy = 0;
  for (let i = 0; i < 5; i++) world.step();
  assert.ok(world.balls[0].vx < 0);
  assert.equal(world.cleared, 0);
});

test('rejects overlapping ball collision envelopes and reserves one unit of clearance', () => {
  assert.match(preset.validate({ ...base, count: 26 }), /Шарику тесно между кольцами/);
  const cfg = { ...base, count: 3, inner: 116, outer: 160 };
  assert.equal(preset.validate(cfg), null); // Step 22 = 2 × 8 + 5 + 1
  assert.match(preset.validate({ ...cfg, inner: 117 }), /Шарику тесно между кольцами/);
  assert.match(preset.validate({ ...cfg, radius: 9 }), /Шарику тесно между кольцами/);
  assert.match(preset.validate({ ...cfg, thickness: 6 }), /Шарику тесно между кольцами/);
});

test('clears the first ring before bouncing off a second ring with an opposite gap', () => {
  const cfg = { ...straight, count: 12, outcome: 'remove', boost: 0 };
  assert.equal(preset.validate(cfg), null);
  const world = createWorld(cfg, 17);
  const ball = world.balls[0];
  ball.vy = 0;
  world.rings[1].angle = Math.PI;
  for (let i = 0; i < 60 && ball.vx > 0; i++) world.step();
  assert.ok(ball.vx < 0, 'second ring still blocks the ball');
  assert.equal(world.cleared, 1);
  assert.ok(world.rings[0].removedAt !== null);
  assert.equal(world.rings[1].cleared, false);
});

test('default scene reveals several rings without clearing the whole spiral immediately', () => {
  assert.equal(preset.validate(base), null);
  for (const seed of [42017, 1, 2, 123, 4294967295]) {
    const world = createWorld(base, seed);
    for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) world.step();
    assert.ok(world.cleared > 0 && world.cleared < base.count, `seed ${seed} cleared ${world.cleared} rings`);
  }
  const world = createWorld(base, 42017);
  for (let i = 0; i < 30 * TICKS_PER_SECOND && !world.finished; i++) world.step();
  assert.ok(world.finished);
});

test('validation and deterministic randomization preserve locks and live-only scope', () => {
  assert.equal(parseSeed(' 00042 '), 42);
  assert.equal(parseSeed('4294967296'), null);
  assert.ok(preset.validate({ ...base, gap: 15, radius: 17 }));
  assert.ok(preset.validate({ ...base, count: 32, outer: 160 }));
  assert.ok(preset.validate({ ...base, y: 70 }));
  assert.ok(preset.validate({ ...base, spin: Infinity }));
  const locks = new Set(['inner', 'glow']);
  const mixed = vary(preset, base, locks, 19, 'all');
  assert.ok(mixed);
  assert.equal(mixed.inner, base.inner);
  assert.deepEqual(mixed, vary(preset, base, locks, 19, 'all'));
  const visual = vary(preset, base, locks, 19, 'visual');
  assert.ok(visual);
  assert.equal(visual.glow, base.glow);
  for (const key of Object.keys(base)) if (preset.schema[key].mode === 'reset') assert.equal(visual[key], base[key]);
});
