import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const preset = presets.find((p) => p.id === 'rainbow-tube');
const base = defaults(preset.schema);

test('Rainbow Tube defaults are valid, deterministic across FPS and emit debounced bounce events', () => {
  assert.equal(preset.validate(base), null);
  assert.equal(preset.passSound, true);

  const snapshots = [30, 60, 120].map((fps) => {
    const world = createWorld(base, 42017);
    const clock = createClock();
    for (let i = 0; i <= fps * 4; i++) clock.frame(i / fps * 1000, 1, world.step);
    assert.equal(world.tick, 4 * TICKS_PER_SECOND);
    return structuredClone({ ball: world.ball, bounces: world.bounces, trailLen: world.trail.length });
  });
  assert.deepEqual(snapshots[0], snapshots[1]);
  assert.deepEqual(snapshots[1], snapshots[2]);

  const world = createWorld(base, 42017);
  const events = [];
  for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
    world.step();
    events.push(...world.drainEvents());
  }
  assert.ok(world.bounces >= 2);
  assert.equal(events.length, world.bounces);
  assert.ok(world.ball.r > base.radius);
  assert.ok(world.trail.length > 60);
});

test('ball grows up to arena radius and finishes when filling circle; zero growth never finishes', () => {
  const fastGrow = { ...base, growth: 40, bounce: 1.02 };
  const world = createWorld(fastGrow, 17);
  for (let i = 0; i < 20 * TICKS_PER_SECOND && !world.finished; i++) world.step();
  assert.equal(world.finished, true);
  assert.ok(world.ball.r >= world.maxR - 0.01);

  assert.equal(preset.endless({ ...base, growth: 0 }), true);
  assert.equal(preset.endless(base), false);

  // Sliding/resting at low bounce does not blow up bounces via microstep spam.
  const settled = createWorld({ ...base, speed: 0, bounce: 0.6, growth: 1, gravity: 900 }, 17);
  for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) settled.step();
  assert.ok(settled.bounces < 15, `too many debounced bounces while settling: ${settled.bounces}`);
});

test('wall slide parameter switches smoothly between elastic bounce and circular gliding', () => {
  assert.equal(preset.schema.bounce.visible?.(base), true);
  assert.equal(preset.schema.bounce.visible?.({ ...base, slide: 100 }), false);

  const gliding = createWorld({ ...base, slide: 100, speed: 420, gravity: 520, growth: 0.5 }, 42017);
  let rimTicks = 0;
  for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
    gliding.step();
    const wall = gliding.maxR - gliding.ball.r;
    if (Math.hypot(gliding.ball.x, gliding.ball.y) >= wall - 2) rimTicks++;
  }
  assert.ok(rimTicks > 90, `expected ball to glide along the circle rim, got ${rimTicks} rim ticks`);
  assert.ok(gliding.bounces >= 2, `expected rim glide/impact events to trigger growth & color updates`);
  assert.ok(gliding.ball.r > base.radius);
});
