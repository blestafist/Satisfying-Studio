import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const preset = presets.find((p) => p.id === 'spiral-breaker');
const base = defaults(preset.schema);

test('Spiral Breaker defaults are valid, deterministic across FPS and launch progressively stronger shots', () => {
  assert.equal(preset.validate(base), null);
  assert.equal(preset.passSound, true);
  assert.equal(preset.endless?.(base), false);

  const snapshots = [30, 60, 120].map((fps) => {
    const world = createWorld(base, 42017);
    const clock = createClock();
    for (let i = 0; i <= fps * 4; i++) clock.frame(i / fps * 1000, 1, world.step);
    assert.equal(world.tick, 4 * TICKS_PER_SECOND);
    return structuredClone({ balls: world.balls, sleeping: world.sleeping, woken: world.woken, shotsFired: world.shotsFired });
  });
  assert.deepEqual(snapshots[0], snapshots[1]);
  assert.deepEqual(snapshots[1], snapshots[2]);

  const world = createWorld(base, 42017);
  assert.ok(world.total > 400, `expected dense spiral nodes, got ${world.total}`);
  const events = [];
  for (let i = 0; i < 6 * TICKS_PER_SECOND && !world.finished; i++) {
    world.step();
    events.push(...world.drainEvents());
  }
  assert.ok(world.shotsFired >= 2, 'subsequent stronger shots fire on interval');
  assert.ok(world.woken > 15, `expected balls to wake physics nodes, got ${world.woken}`);
  assert.equal(world.sleeping + world.woken, world.total);
  assert.ok(events.length > 0 && events.length <= world.woken);
});

test('strong launch climbs through spiral to center crystal and finishes round', () => {
  const strong = { ...base, startSpeed: 1350, speedStep: 120, turns: 3, drag: 0.08 };
  const world = createWorld(strong, 17);
  for (let i = 0; i < 15 * TICKS_PER_SECOND && !world.finished; i++) world.step();
  assert.equal(world.finished, true);
  assert.ok(preset.validate({ ...base, outer: base.inner + 20 }));
  assert.ok(preset.validate({ ...base, turns: 6.5, ballRadius: 20 }));
});

test('default is 1 climbing ball, spawns next on rollback, fades old one and progresses ~2-3 boosts per ring', () => {
  assert.equal(base.maxBalls, 1);
  // While the ball is still climbing upward on a fast launch, shotsFired stays 1.
  const climbing = createWorld({ ...base, startSpeed: 950, gravity: 400 }, 17);
  for (let i = 0; i < 60; i++) climbing.step();
  assert.equal(climbing.shotsFired, 1);

  // Weak bottom launch stalls, starts rolling backward, spawns shot 2 immediately, and clears the failed ball cleanly.
  const weak = createWorld({ ...base, startSpeed: 360, speedStep: 100 }, 17);
  for (let i = 0; i < 3 * TICKS_PER_SECOND && weak.shotsFired === 1; i++) weak.step();
  assert.ok(weak.shotsFired >= 2, `expected next shot once weak shot rolled back, got ${weak.shotsFired}`);
  assert.ok(weak.balls.length >= 2, 'new ball should spawn immediately while the rolling-back ball fades out');
  for (let i = 0; i < 50; i++) weak.step();
  assert.equal(weak.balls.length, 1, 'old failed ball clears quickly so spiral stays clean');

  // Default progression reaches the crystal smoothly across multiple turns (roughly 2-3 boosts per turn).
  const full = createWorld(base, 42017);
  let maxLoose = 0;
  for (let i = 0; i < 60 * TICKS_PER_SECOND && !full.finished; i++) {
    full.step();
    if (full.looseNodes.length > maxLoose) maxLoose = full.looseNodes.length;
  }
  assert.equal(full.finished, true);
  assert.ok(full.shotsFired >= 7 && full.shotsFired <= 16, `expected 7..16 progressive shots for 5 turns, got ${full.shotsFired}`);
  assert.ok(maxLoose < 160, `expected loose blue balls to dissipate instead of piling up, peak was ${maxLoose}`);

  // Once no new sleeping nodes are disturbed, loose blue debris fades away instead of piling up.
  const drain = createWorld({ ...base, startSpeed: 500, speedStep: 0 }, 17);
  for (let i = 0; i < 60; i++) drain.step();
  assert.ok(drain.woken > 5);
  for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) drain.step();
  assert.equal(drain.looseNodes.length, 0, 'aged loose blue balls should fade out instead of piling up at bottom');
});
