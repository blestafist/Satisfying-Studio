import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const preset = presets.find((p) => p.id === 'chain-spawner');
const base = defaults(preset.schema);

test('defaults are valid and deterministic across seeds', () => {
  assert.ok(preset);
  assert.equal(preset.passSound, true);
  assert.equal(preset.endless(base), false);
  assert.equal(preset.endless({ ...base, outsideMode: 'clamp' }), true);
  assert.equal(preset.validate(base), null);

  const a = createWorld(base, 42017);
  const b = createWorld(base, 42017);
  for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
    a.step();
    b.step();
  }
  assert.equal(a.count, b.count);
  assert.equal(a.kills, b.kills);
  assert.equal(a.escaped, b.escaped);
  assert.deepEqual(a.hunter, b.hunter);
});

test('gravity pulls only the large white ball while small dots fly linearly without gravity', () => {
  const world = createWorld({ ...base, gravity: 480, initialDots: 1, dotSpeed: 20 }, 42017);
  const startVy = world.hunter.vy;
  const dotVx0 = world.vxs[0];
  const dotVy0 = world.vys[0];
  for (let i = 0; i < 30; i++) world.step();
  assert.ok(world.hunter.vy > startVy, 'white ball accelerates downward under gravity');
  assert.equal(world.vxs[0], dotVx0, 'small dot vx unchanged');
  assert.equal(world.vys[0], dotVy0, 'small dot vy unchanged without gravity');
});

test('hitting one small ball removes it and spawns spawnPerHit in the center spawn ring', () => {
  const quiet = { ...base, initialDots: 1, spawnPerHit: 2, dotSpeed: 0, hunterSpeed: 200, spawnRadius: 12 };
  const world = createWorld(quiet, 11);
  world.xs[0] = 0;
  world.ys[0] = 0;
  world.hunter.x = -30;
  world.hunter.y = 0;
  world.hunter.vx = 200;
  world.hunter.vy = 0;

  for (let i = 0; i < 30 && world.kills === 0; i++) world.step();
  assert.equal(world.kills, 1);
  assert.equal(world.count, 2);
  for (let i = 0; i < world.count; i++) {
    assert.ok(Math.hypot(world.xs[i], world.ys[i]) <= quiet.spawnRadius + 1e-4, 'new dots spawn inside center ring');
    assert.equal(Math.hypot(world.vxs[i], world.vys[i]), 0);
  }
});

test('small balls leaving the white circle untouched vanish and finish the round at 0', () => {
  const world = createWorld({ ...base, initialDots: 1, dotSpeed: 220, hunterSpeed: 80 }, 3);
  world.xs[0] = base.arena - 2;
  world.ys[0] = 0;
  world.vxs[0] = 220;
  world.vys[0] = 0;
  // Place hunter far away on the opposite side.
  world.hunter.x = -base.arena * 0.5;
  world.hunter.y = 0;
  world.hunter.vx = 0;
  world.hunter.vy = 80;

  for (let i = 0; i < 15 && !world.finished; i++) world.step();
  assert.equal(world.escaped, 1);
  assert.equal(world.count, 0);
  assert.equal(world.finished, true);
});

test('maxDots budget is strictly respected and clamp mode keeps dots inside the square', () => {
  const capped = createWorld({ ...base, initialDots: 20, maxDots: 25, spawnPerHit: 6, dotSpeed: 40, outsideMode: 'clamp' }, 5);
  for (let i = 0; i < 10 * TICKS_PER_SECOND; i++) {
    capped.step();
    assert.ok(capped.count <= 25);
  }
  assert.equal(capped.escaped, 0);
  const limit = capped.hunter.r ? base.arena * 1.06 - base.dotRadius + 1e-3 : base.arena * 1.06;
  for (let i = 0; i < capped.count; i++) {
    assert.ok(Math.abs(capped.xs[i]) <= limit && Math.abs(capped.ys[i]) <= limit);
  }
});

test('validate rejects invalid sizes or counts', () => {
  assert.match(preset.validate({ ...base, initialDots: 20, maxDots: 10 }) || '', /больше/);
  assert.match(preset.validate({ ...base, arena: 180, spawnRadius: 40 }) || '', /слишком велик/);
  assert.match(preset.validate({ ...base, dotRadius: 99 }) || '', /Проверьте/);
});
