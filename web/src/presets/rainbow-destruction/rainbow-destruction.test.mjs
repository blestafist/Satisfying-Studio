import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const rainbow = presets.find(({ id }) => id === 'rainbow-destruction');
const base = defaults(rainbow.schema);
const place = (world, x, y, vx = 0, vy = 0) => { world.balls.length = 1; Object.assign(world.balls[0], { x, y, vx, vy }); };
const destroyed = (world) => [...world.strength.keys()].filter((i) => world.strength[i] === 0);

test('defaults are valid, in the 5–12k target, deterministic and not wiped instantly', () => {
  assert.equal(rainbow.validate(base), null);
  const a = rainbow.create(base, 42017), b = rainbow.create(base, 42017);
  assert.ok(a.status[1] >= 5000 && a.status[1] <= 12000, `cells ${a.status[1]}`);
  for (let i = 0; i < TICKS_PER_SECOND; i++) { a.step(); b.step(); }
  assert.deepEqual(a.status, b.status);
  assert.ok(a.status[0] < a.status[1] && a.status[0] > a.status[1] * 0.5);
  assert.equal(rainbow.endless(base), false);
  assert.equal(rainbow.endless({ ...base, regen: 2 }), true);
});

test('only cells inside the damage radius are destroyed', () => {
  const p = { ...base, gravity: 0, damage: 12 };
  const world = createWorld(p, 1);
  place(world, 0, 0);
  world.step();
  const gone = destroyed(world);
  assert.ok(gone.length > 0);
  for (const i of gone) assert.ok(Math.hypot(world.xs[i], world.ys[i]) <= 12 + 1e-4);
  for (let i = 0; i < world.total; i++) if (Math.hypot(world.xs[i], world.ys[i]) < 11.9) assert.equal(world.strength[i], 0);
});

test('a fast ball leaves a continuous track without holes', () => {
  const p = { ...base, gravity: 0, speed: 1000, damage: 6, shape: 'rect', fieldWidth: 600, fieldHeight: 200, layout: 'square', spacing: 4 };
  assert.equal(rainbow.validate(p), null);
  const world = createWorld(p, 1);
  place(world, -250, 0, 1000, 0);
  for (let i = 0; i < 0.4 * TICKS_PER_SECOND; i++) world.step();
  for (let i = 0; i < world.total; i++) {
    if (Math.abs(world.ys[i]) < 0.1 && world.xs[i] > -240 && world.xs[i] < 140) assert.equal(world.strength[i], 0, `hole at x=${world.xs[i]}`);
  }
});

test('strength takes one hit per ball per tick; regeneration is repeatable', () => {
  const p = { ...base, gravity: 0, strength: 3, regen: 1 };
  const world = createWorld(p, 1);
  place(world, 0, 0);
  world.step();
  const centre = [...world.strength.keys()].find((i) => Math.hypot(world.xs[i], world.ys[i]) < 3);
  assert.equal(world.strength[centre], 2);
  world.balls[0].x = 200;
  for (let i = 0; i < 1.1 * TICKS_PER_SECOND; i++) world.step();
  assert.equal(world.strength[centre], 3);
  const again = createWorld(p, 1);
  place(again, 0, 0); again.step(); again.balls[0].x = 200;
  for (let i = 0; i < 1.1 * TICKS_PER_SECOND; i++) again.step();
  assert.deepEqual(again.strength, world.strength);
});

test('validation caps the cell budget before allocating', () => {
  assert.match(rainbow.validate({ ...base, shape: 'rect', fieldWidth: 660, fieldHeight: 1180, spacing: 3 }), /ячеек/);
});
