import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const multiplier = presets.find(({ id }) => id === 'ball-multiplier');
const base = defaults(multiplier.schema);
// No arcs, no gravity: balls stay exactly where a test puts them.
const quiet = { ...base, arcs: 0, gravity: 0, speed: 0, cooldown: 0.5, triggers: 2, action1: 'x3', action2: 'split' };
function single(p, seed = 1) {
  const world = createWorld(p, seed);
  world.balls.length = 1;
  Object.assign(world.balls[0], { x: 0, y: 0, vx: 0, vy: 0, inside: 0 });
  return world;
}
const moveTo = (ball, t) => Object.assign(ball, { x: t.x, y: t.y, vx: 0, vy: 0 });

test('defaults are valid and deterministic; the scene grows from the start', () => {
  assert.equal(multiplier.validate(base), null);
  const a = multiplier.create(base, 42017), b = multiplier.create(base, 42017);
  for (let i = 0; i < 10 * TICKS_PER_SECOND; i++) { a.step(); b.step(); }
  assert.deepEqual(a.status, b.status);
  assert.ok(a.status[0] > 1);
});

test('×3 adds two copies once; holding inside does not refire; exit and re-entry does', () => {
  const world = single(quiet);
  const [x3] = world.triggers;
  moveTo(world.balls[0], x3);
  world.step();
  assert.equal(world.balls.length, 3);
  for (const ball of world.balls) moveTo(ball, x3);
  for (let i = 0; i < TICKS_PER_SECOND; i++) world.step();
  assert.equal(world.balls.length, 3, 'copies start inside and holding is not a new entry');
  world.balls.length = 1;
  world.balls[0].x = 0; world.balls[0].y = 0;
  world.step();
  moveTo(world.balls[0], x3);
  world.step();
  assert.equal(world.balls.length, 3);
});

test('cooldown blocks a fresh entry right after firing', () => {
  const world = single(quiet);
  const [x3] = world.triggers;
  moveTo(world.balls[0], x3);
  world.step();
  world.balls.length = 1;
  world.balls[0].x = 0; world.step();
  moveTo(world.balls[0], x3); world.step();
  assert.equal(world.balls.length, 1, 'within 0.5 s cooldown');
});

test('budget is applied before creation; split on a full pool keeps the original', () => {
  const full = single({ ...quiet, maxBalls: 8 });
  for (let i = 0; i < 7; i++) full.balls.push({ ...full.balls[0], id: 100 + i, x: 0, y: 0 });
  moveTo(full.balls[0], full.triggers[1]);
  const radius = full.balls[0].r;
  full.step();
  assert.equal(full.balls.length, 8);
  assert.equal(full.balls[0].r, radius, 'original untouched');
  const near = single({ ...quiet, maxBalls: 8 });
  for (let i = 0; i < 6; i++) near.balls.push({ ...near.balls[0], id: 100 + i, x: 0, y: 0 });
  moveTo(near.balls[0], near.triggers[0]);
  near.step();
  assert.equal(near.balls.length, 8, '×3 capped to one copy');
});

test('two triggers on one tick resolve in a stable order', () => {
  const run = () => {
    const world = single(quiet);
    world.balls.push({ ...world.balls[0], id: 50 });
    moveTo(world.balls[0], world.triggers[0]);
    moveTo(world.balls[1], world.triggers[1]);
    world.step();
    return world.balls.map((b) => [b.id, b.r, b.x, b.y]);
  };
  const a = run();
  assert.deepEqual(a, run());
  assert.equal(a.length, 5);
});

test('removing the last ball finishes the scene', () => {
  const world = single({ ...quiet, action1: 'remove' });
  moveTo(world.balls[0], world.triggers[0]);
  world.step();
  assert.equal(world.balls.length, 0);
  assert.equal(world.finished, true);
});

test('wall bounce supports bounce > 1 and boost while respecting speed cap', () => {
  const world = single({ ...quiet, bounce: 1.2, boost: 25, cap: 500 });
  const ball = world.balls[0];
  Object.assign(ball, { x: 0, y: quiet.arena - ball.r - 1, vx: 0, vy: 200 });
  world.step();
  assert.ok(ball.vy < -240, 'ball bounces back faster when bounce > 1 and boost > 0');
  Object.assign(ball, { x: 0, y: quiet.arena - ball.r - 1, vx: 0, vy: 500 });
  world.step();
  assert.ok(Math.hypot(ball.vx, ball.vy) <= 500 + 1e-9, 'wall kick stays within speed cap');
});
