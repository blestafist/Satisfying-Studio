import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const preset = presets.find((p) => p.id === 'spiral-breaker');
const base = defaults(preset.schema);

test('Spiral Breaker defaults are valid, deterministic across FPS and smash nodes cleanly', () => {
  assert.equal(preset.validate(base), null);
  assert.equal(preset.passSound, true);
  assert.equal(preset.endless?.(base), false);

  const snapshots = [30, 60, 120].map((fps) => {
    const world = createWorld(base, 42017);
    const clock = createClock();
    for (let i = 0; i <= fps * 4; i++) clock.frame(i / fps * 1000, 1, world.step);
    assert.equal(world.tick, 4 * TICKS_PER_SECOND);
    return structuredClone({ balls: world.balls, aliveCount: world.aliveCount, smashed: world.smashed });
  });
  assert.deepEqual(snapshots[0], snapshots[1]);
  assert.deepEqual(snapshots[1], snapshots[2]);

  const world = createWorld(base, 42017);
  assert.ok(world.total > 400, `expected dense spiral nodes, got ${world.total}`);
  const events = [];
  for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
    world.step();
    events.push(...world.drainEvents());
  }
  assert.ok(world.smashed > 20, `expected balls to smash nodes, got ${world.smashed}`);
  assert.equal(world.aliveCount + world.smashed, world.total);
  assert.ok(events.length > 0 && events.length < world.smashed, 'audio events are debounced');
});

test('Spiral Breaker validates corridor clearance against ball size', () => {
  assert.ok(preset.validate({ ...base, outer: base.inner + 20 }));
  assert.ok(preset.validate({ ...base, turns: 7, ballRadius: 22 }));
});
