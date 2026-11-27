import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const erosion = presets.find(({ id }) => id === 'ring-erosion');
const base = defaults(erosion.schema);
const still = (world, x, y) => { world.movers.length = 1; Object.assign(world.movers[0], { x, y, vx: 0, vy: 0 }); };

test('defaults are valid, deterministic and erode gradually', () => {
  assert.equal(erosion.validate(base), null);
  assert.equal(erosion.endless(base), false);
  assert.equal(erosion.endless({ ...base, regen: 'gradual' }), true);
  const a = erosion.create(base, 42017), b = erosion.create(base, 42017);
  for (let i = 0; i < TICKS_PER_SECOND; i++) { a.step(); b.step(); }
  assert.deepEqual(a.status, b.status);
  assert.ok(a.status[0] < a.status[1], 'something eroded in 1 s');
  assert.ok(a.status[0] > a.status[1] * 0.5, 'not wiped out in 1 s');
});

test('a resting object damages only the segment under it, across the 0°/360° seam', () => {
  const p = { ...base, count: 1, inner: 100, outer: 200, spin: 0, segments: 36, strength: 1, damage: 2, thickness: 2 };
  const world = createWorld(p, 1);
  still(world, 100, 8); // ≈4.6°, reach ≈1.7° → segment 0 only
  world.step();
  assert.equal(world.strength[0], 0);
  assert.equal(world.alive, 35);
  const seam = createWorld(p, 1);
  still(seam, 100, 0); // exactly on the seam → segments 35 and 0
  seam.step();
  assert.equal(seam.strength[0], 0);
  assert.equal(seam.strength[35], 0);
  assert.equal(seam.alive, 34);
});

test('one hit per object per tick; damage stays in ring-local coordinates', () => {
  const p = { ...base, count: 1, inner: 100, outer: 200, spin: 90, segments: 36, strength: 5, damage: 2, thickness: 2, speed: 20 };
  const world = createWorld(p, 1);
  still(world, 100, 0.5);
  world.step();
  assert.equal(world.strength[0], 4, 'substeps do not multiply hits');
});

test('no regeneration without it; delayed regeneration restores after the delay', () => {
  const p = { ...base, count: 1, inner: 100, outer: 200, spin: 0, segments: 36, strength: 1, damage: 2, thickness: 2 };
  const none = createWorld(p, 1);
  still(none, 100, 0.5); none.step(); none.movers[0].x = 0;
  for (let i = 0; i < 5 * TICKS_PER_SECOND; i++) none.step();
  assert.equal(none.strength[0], 0);
  const delay = createWorld({ ...p, regen: 'delay', regenDelay: 1 }, 1);
  still(delay, 100, 0.5); delay.step(); delay.movers[0].x = 0;
  for (let i = 0; i < 1.5 * TICKS_PER_SECOND; i++) delay.step();
  assert.equal(delay.strength[0], 1);
  assert.equal(delay.alive, 36);
});

test('validation caps rings × segments', () => {
  assert.match(erosion.validate({ ...base, count: 40, segments: 360 }), /сегмент/);
});
