import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { vary } from '../../simulation/variation.ts';
import { createWorld } from './physics.ts';
import { drawParticleFans } from './render.ts';

const preset = presets.find((entry) => entry.id === 'particle-fans');
const base = defaults(preset.schema);
const stationary = { ...base, balls: 2, rays: 1, speed: 0, spin: 0, length: 0 };
const place = (ball, x, y, angle, vx = 0, vy = 0) => Object.assign(ball, { x, y, angle, vx, vy });

test('a ball ignores its own ray and ray–ray intersections do not extinguish either ray', () => {
  const world = createWorld(stationary, 1);
  const [left, right] = world.balls;
  place(left, -40, 0, 0);
  place(right, 40, -40, Math.PI / 2);
  for (let i = 0; i < 120; i++) world.step();
  assert.equal(left.rays[0].hit, null);
  assert.equal(right.rays[0].hit, null);
  assert.equal(world.remaining, 2);
});

test('foreign contact extinguishes only the contacted ray and losing the last ray eliminates its owner', () => {
  const world = createWorld({ ...stationary, rays: 2, aperture: 90 }, 1);
  const [left, right] = world.balls;
  place(left, -80, 0, Math.PI / 4);
  place(right, 20, 0, 0);
  world.step();
  assert.equal(left.rays[0].hit.tick, 1);
  assert.equal(left.rays[1].hit, null);
  assert.equal(left.eliminatedAt, null);
  place(right, -80, 80, 0);
  world.step();
  assert.equal(left.rays[0].hit.tick, 1);
  assert.equal(left.rays[1].hit.tick, 2);
  assert.equal(left.eliminatedAt, 2);
  assert.equal(world.remaining, 1);
  assert.deepEqual(world.result, { kind: 'winner', ballId: right.id });
  world.step();
  assert.equal(world.tick, 2);
});

test('last rays hit on different substeps still eliminate both owners on the same tick', () => {
  for (const reverse of [false, true]) {
    const world = createWorld({ ...stationary, radius: 4, spin: 180, direction: 'counterclockwise' }, 1);
    const [left, right] = world.balls;
    place(left, -230, 0, 0);
    place(right, 230, 0, Math.PI + 0.018);
    if (reverse) world.balls.reverse();
    world.step();
    assert.deepEqual(world.balls.map((ball) => ball.eliminatedAt), [1, 1]);
    assert.equal(world.remaining, 0);
    assert.deepEqual(world.result, { kind: 'draw' });
  }
});

test('detects fast linear and rotational crossings between base-tick endpoints', () => {
  const fast = { ...stationary, radius: 4, speed: 1200 };
  assert.equal(preset.validate(fast), null);
  const world = createWorld(fast, 1);
  place(world.balls[0], -40, 0, 0);
  place(world.balls[1], 40, -5, Math.PI / 2, 0, 1200);
  world.step();
  assert.ok(Math.abs(world.balls[1].y - 5) < 1e-9);
  assert.equal(world.balls[0].rays[0].hit.tick, 1);

  const rotating = { ...stationary, radius: 4, spin: 180, direction: 'clockwise' };
  assert.equal(preset.validate(rotating), null);
  const spin = createWorld(rotating, 1);
  place(spin.balls[0], -240, 0, -Math.PI / 240);
  place(spin.balls[1], 240, 0, 0);
  spin.step();
  assert.equal(spin.balls[0].rays[0].hit.tick, 1);
  assert.deepEqual(spin.result, { kind: 'winner', ballId: 1 });
});

test('rays respect their length cap, balls reflect inside the arena without mutual collisions', () => {
  const world = createWorld({ ...stationary, length: 50, speed: 1200 }, 1);
  const [left, right] = world.balls;
  const wall = base.arenaRadius - base.radius;
  place(left, wall - 2, 0, Math.PI, 1200);
  place(right, wall - 90, 0, Math.PI);
  world.step();
  assert.equal(left.rays[0].hit, null);
  assert.equal(left.rays[0].length, 50);
  assert.equal(left.vx, -1200);
  assert.ok(Math.hypot(left.x, left.y) <= wall);
  place(left, -5, 0, Math.PI, 1200);
  place(right, 5, 0, 0, -1200);
  world.step();
  assert.equal(left.vx, 1200);
  assert.equal(right.vx, -1200);
});

test('registry reports live status and an exact timeout without advancing past the round', () => {
  const run = preset.create({ ...stationary, length: 20, roundSeconds: 1 }, 1);
  assert.equal(run.resultLabel, undefined);
  assert.equal(run.finished, false);
  assert.deepEqual(run.status, [2, 2]);
  for (let i = 0; i <= TICKS_PER_SECOND; i++) run.step();
  assert.equal(run.tick, TICKS_PER_SECOND);
  assert.equal(run.finished, true);
  assert.match(run.resultLabel, /Лимит времени/);
  assert.deepEqual(run.status, [2, 2]);

  const winner = preset.create(base, 42017);
  while (!winner.finished) winner.step();
  assert.match(winner.resultLabel, /Победил шарик №\d+/);
  assert.deepEqual(winner.status, [1, 6]);
});

test('fixed ticks are deterministic across frame rates, reset and live visual changes', () => {
  const snapshot = (world) => structuredClone({ tick: world.tick, balls: world.balls, result: world.result });
  const visual = { ...base, palette: 'candy', sparks: 0, lineWidth: 5, trailFade: 0, blend: 'normal', glow: 0 };
  const snapshots = [30, 60, 120].map((fps) => {
    const p = fps === 60 ? visual : base;
    const world = createWorld(p, 42017);
    const clock = createClock();
    for (let i = 0; i <= fps * 2; i++) clock.frame(i / fps * 1000, 1, world.step);
    return snapshot(world);
  });
  assert.deepEqual(snapshots[0], snapshots[1]);
  assert.deepEqual(snapshots[0], snapshots[2]);
  assert.deepEqual(snapshot(createWorld(base, 42017)), snapshot(createWorld(base, 42017)));
  assert.notDeepEqual(snapshot(createWorld(base, 1)), snapshot(createWorld(base, 2)));

  const world = createWorld(base, 42017);
  while (!world.result) world.step();
  const before = snapshot(world);
  function render(params, tick) {
    const ops = [];
    const gradient = { addColorStop(...args) { ops.push(['addColorStop', ...args]); } };
    const ctx = new Proxy({ canvas: { width: 720, height: 1280 }, createRadialGradient: () => gradient }, {
      get: (object, key) => object[key] ?? ((...args) => ops.push([key, ...args])),
      set: (object, key, value) => { ops.push([key, value === gradient ? 'gradient' : value]); return true; },
    });
    drawParticleFans(ctx, world, base, params, tick);
    return ops;
  }
  const frame = render(base, world.tick);
  assert.deepEqual(frame, render(base, world.tick));
  assert.notDeepEqual(frame, render(visual, world.tick));
  assert.notDeepEqual(frame, render(base, world.tick + TICKS_PER_SECOND * 2));
  assert.deepEqual(snapshot(world), before);
});

test('validated defaults start separated, reveal ray losses across seeds and settle before or at timeout', () => {
  assert.equal(preset.validate(base), null);
  assert.ok(preset.validate({ ...base, x: 180 }));
  assert.ok(preset.validate({ ...base, spread: 25, radius: 20 }));
  assert.ok(preset.validate({ ...base, length: 5 }));
  assert.ok(preset.validate({ ...base, spin: Infinity }));
  for (const seed of [42017, 0, 1, 2, 7, 123, 4294967295]) {
    const world = createWorld(base, seed);
    for (const [i, ball] of world.balls.entries()) {
      assert.ok(Math.hypot(ball.x, ball.y) <= base.arenaRadius - base.radius);
      for (const other of world.balls.slice(i + 1)) assert.ok(Math.hypot(ball.x - other.x, ball.y - other.y) >= 2 * base.radius + 4);
      for (const ray of ball.rays) {
        assert.ok(Math.abs(Math.hypot(ball.x + ray.dx * ray.length, ball.y + ray.dy * ray.length) - base.arenaRadius) < 1e-9);
      }
    }
    for (let i = 0; i < TICKS_PER_SECOND; i++) world.step();
    assert.equal(world.remaining, base.balls, `seed ${seed} lost a fan in the first second`);
    for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) world.step();
    assert.ok(world.balls.some((ball) => ball.rays.some((ray) => ray.hit)), `seed ${seed} had no contact by four seconds`);
    while (!world.result && world.tick < base.roundSeconds * TICKS_PER_SECOND) world.step();
    assert.equal(world.result?.kind, 'winner', `seed ${seed} did not reach a winner by the limit`);
  }
  const locks = new Set(['spread', 'glow']);
  for (let seed = 0; seed < 32; seed++) {
    const varied = vary(preset, base, locks, seed, 'all');
    assert.ok(varied);
    assert.equal(preset.validate(varied), null);
    assert.equal(varied.spread, base.spread);
    assert.equal(varied.glow, base.glow);
  }
});
