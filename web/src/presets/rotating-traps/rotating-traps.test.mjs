import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { createWorld } from './physics.ts';

const traps = presets.find(({ id }) => id === 'rotating-traps');
const base = defaults(traps.schema);

test('Rotating Traps defaults are valid, endless and deterministic', () => {
  assert.equal(traps.validate(base), null);
  assert.equal(traps.endless(base), true);
  const a = traps.create(base, 42017), b = traps.create(base, 42017);
  for (let i = 0; i < 5 * TICKS_PER_SECOND; i++) { a.step(); b.step(); }
  assert.equal(a.finished, false);
  assert.deepEqual(a.status, b.status);
});

test('balls stay inside the arena, finite, with moving overlapping traps', () => {
  const p = { ...base, count: 8, trapRadius: 110, orbit: 60, balls: 24, speed: 700, gravity: 1200, spin: 200, spinMode: 'sync' };
  assert.equal(traps.validate(p), null);
  for (const seed of [1, 7, 99]) {
    const world = createWorld(p, seed);
    for (let i = 0; i < 10 * TICKS_PER_SECOND; i++) {
      world.step();
      for (const ball of world.balls) {
        assert.ok(Number.isFinite(ball.x) && Number.isFinite(ball.vx), 'finite');
        assert.ok(Math.hypot(ball.x, ball.y) <= p.arena - p.radius + 1e-6, 'inside arena');
      }
    }
  }
});

test('a ball entering through the gap counts one transit; a bounce off the wall counts none', () => {
  const p = { ...base, count: 1, orbit: 0, spin: 0, orbitSpeed: 0, pulse: 0, gravity: 0, balls: 1, phase: 0, friction: 0, bounce: 1 };
  assert.equal(traps.validate(p), null);
  // Through the open sector at angle 0 (from outside, heading to the centre).
  const through = createWorld(p, 1);
  Object.assign(through.balls[0], { x: 200, y: 0, vx: -300, vy: 0, inside: [false] });
  for (let i = 0; i < TICKS_PER_SECOND / 2; i++) through.step();
  assert.equal(through.passes, 1);
  assert.equal(through.balls[0].inside[0], true);
  // Into the solid side (angle 180°): reflected, never inside.
  const wall = createWorld(p, 1);
  Object.assign(wall.balls[0], { x: -200, y: 0, vx: 300, vy: 0, inside: [false] });
  for (let i = 0; i < TICKS_PER_SECOND / 2; i++) wall.step();
  assert.equal(wall.passes, 0);
  assert.ok(wall.balls[0].vx < 0, 'bounced back');
});

test('rejects too fast surfaces and traps outside the arena', () => {
  assert.match(traps.validate({ ...base, spin: 240, trapRadius: 200, orbit: 0, orbitSpeed: 90, pulse: 0.4, pulseRate: 2 }), /.+/);
  assert.match(traps.validate({ ...base, orbit: 260, trapRadius: 200 }), /арен/);
});
