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
const stationary = { ...base, balls: 2, threads: 1, speed: 0 };
const r = base.arenaRadius;
const place = (ball, x, y, vx = 0, vy = 0) => Object.assign(ball, { x, y, vx, vy });
const pin = (ball, index, x, y) => { ball.threads[index].anchor = { x, y }; };

test('a ball ignores its own threads and crossing threads do not cut one another', () => {
  const world = createWorld(stationary, 1);
  const [left, right] = world.balls;
  place(left, -80, 0);
  place(right, 0, -70);
  pin(left, 0, r, 0);
  pin(right, 0, 0, r);
  for (let i = 0; i < 120; i++) world.step();
  assert.equal(left.threads[0].cut, null);
  assert.equal(right.threads[0].cut, null);
  assert.equal(world.remaining, 2);
});

test('a touch cuts only the contacted thread and losing the last one eliminates its owner', () => {
  const world = createWorld({ ...stationary, threads: 2 }, 1);
  const [left, right] = world.balls;
  place(left, -80, 0);
  place(right, 20, 0);
  pin(left, 0, r, 0);
  pin(left, 1, -80, Math.sqrt(r ** 2 - 80 ** 2));
  pin(right, 0, r, 0);
  pin(right, 1, 0, r);
  world.step();
  const cut = left.threads[0].cut;
  assert.equal(cut.tick, 1);
  assert.ok(Math.hypot(cut.x - 20, cut.y) < 1e-9);
  assert.equal(left.threads[1].cut, null);
  assert.equal(left.eliminatedAt, null);
  place(right, -80, 80);
  world.step();
  assert.equal(left.threads[0].cut.tick, 1);
  assert.equal(left.threads[1].cut.tick, 2);
  assert.equal(left.eliminatedAt, 2);
  assert.equal(world.remaining, 1);
  assert.deepEqual(world.result, { kind: 'winner', ballId: right.id });
  world.step();
  assert.equal(world.tick, 2);
});

test('last threads cut on different substeps still eliminate both owners on the same tick', () => {
  for (const reverse of [false, true]) {
    const world = createWorld({ ...stationary, radius: 4, speed: 1200 }, 1);
    const [left, right] = world.balls;
    place(left, -80, 0);
    place(right, 80, -5, 0, 1200);
    pin(left, 0, r, 0);
    pin(right, 0, -r, 0);
    if (reverse) world.balls.reverse();
    world.step();
    assert.deepEqual(world.balls.map((ball) => ball.eliminatedAt), [1, 1]);
    assert.equal(world.remaining, 0);
    assert.deepEqual(world.result, { kind: 'draw' });
  }
});

test('detects both a fast visitor crossing a thread and a thread sweeping past a stationary visitor', () => {
  const fast = { ...stationary, radius: 4, speed: 1200 };
  assert.equal(preset.validate(fast), null);
  for (const ownerMoves of [false, true]) {
    const world = createWorld(fast, 1);
    const [owner, visitor] = world.balls;
    place(owner, -90, ownerMoves ? -5 : 0, 0, ownerMoves ? 1200 : 0);
    place(visitor, -78, ownerMoves ? 0 : -5, 0, ownerMoves ? 0 : 1200);
    pin(owner, 0, r, 0);
    pin(visitor, 0, 0, r);
    world.step();
    assert.ok(Math.abs((ownerMoves ? owner : visitor).y - 5) < 1e-9);
    assert.equal(owner.threads[0].cut.tick, 1);
    assert.deepEqual(world.result, { kind: 'winner', ballId: visitor.id });
  }
});

test('thread ends stay pinned after a bounce and a bounce does not add a thread', () => {
  const world = createWorld({ ...stationary, speed: 1200 }, 1);
  const [right, left] = world.balls;
  const wall = base.arenaRadius - base.radius;
  place(right, wall - 2, 0, 1200);
  place(left, -80, 0);
  pin(right, 0, 0, r);
  pin(left, 0, -r, 0);
  const before = structuredClone(world.balls.map((ball) => ball.threads));
  world.step();
  assert.equal(right.vx, -1200);
  assert.notEqual(right.x, wall - 2);
  assert.ok(Math.hypot(right.x, right.y) <= wall);
  assert.deepEqual(world.balls.map((ball) => ball.threads), before);
});

test('a thread cannot be cut beyond its owner end', () => {
  const world = createWorld(stationary, 1);
  const [right, left] = world.balls;
  place(right, 0, 0);
  place(left, -30, 0);
  pin(right, 0, r, 0);
  pin(left, 0, -r, 0);
  world.step();
  assert.equal(right.threads[0].cut, null);
  assert.equal(left.threads[0].cut, null);
});

test('registry reports live status and an exact timeout without advancing past the round', () => {
  const run = preset.create({ ...stationary, roundSeconds: 1 }, 1);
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
  assert.deepEqual(winner.status, [1, base.balls]);
});

test('fixed ticks are deterministic across frame rates, reset and live visual changes', () => {
  const snapshot = (world) => structuredClone({ tick: world.tick, balls: world.balls, result: world.result });
  const visual = { ...base, palette: 'candy', sparks: 0, lineWidth: 5, trailFade: 0.65, blend: 'add', glow: 0 };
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

  function render(world, params, tick) {
    const ops = [];
    const ctx = new Proxy({ canvas: { width: 720, height: 1280 } }, {
      get: (object, key) => object[key] ?? ((...args) => ops.push([key, ...args])),
      set: (object, key, value) => { ops.push([key, value]); return true; },
    });
    drawParticleFans(ctx, world, base, params, tick);
    return ops;
  }
  const world = createWorld(base, 42017);
  const threadEnds = () => world.balls.flatMap((ball) => ball.threads.map(({ anchor }) => ['lineTo', anchor.x, anchor.y]));
  const pinned = threadEnds();
  for (const target of [0, TICKS_PER_SECOND]) {
    while (world.tick < target) world.step();
    assert.deepEqual(render(world, base, world.tick).filter(([op]) => op === 'lineTo'), pinned);
  }
  while (!world.result) world.step();
  const before = snapshot(world);
  const frame = render(world, base, world.tick);
  assert.deepEqual(frame, render(world, base, world.tick));
  assert.notDeepEqual(frame, render(world, visual, world.tick));
  const settled = render(world, base, world.tick + TICKS_PER_SECOND * 2);
  assert.notDeepEqual(frame, settled);
  assert.deepEqual(render(world, base), settled);
  assert.deepEqual(snapshot(world), before);
});

test('validated defaults show the fans before any cuts and reach a winner across seeds', () => {
  assert.equal(preset.validate(base), null);
  assert.ok(preset.validate({ ...base, x: 180 }));
  assert.ok(preset.validate({ ...base, spread: 25, radius: 20 }));
  assert.ok(preset.validate({ ...base, anchorSpread: 100 }));
  assert.ok(preset.validate({ ...base, speed: Infinity }));
  for (const seed of [42017, 0, 1, 2, 7, 123, 4294967295]) {
    const world = createWorld(base, seed);
    for (const [i, ball] of world.balls.entries()) {
      assert.ok(Math.hypot(ball.x, ball.y) <= base.arenaRadius - base.radius);
      for (const other of world.balls.slice(i + 1)) assert.ok(Math.hypot(ball.x - other.x, ball.y - other.y) >= 2 * base.radius + 4);
      for (const { anchor } of ball.threads) {
        assert.ok(Math.abs(Math.hypot(anchor.x, anchor.y) - r) < 1e-9);
      }
    }
    for (let i = 0; i < TICKS_PER_SECOND; i++) world.step();
    const hasCuts = () => world.balls.some((ball) => ball.threads.some((thread) => thread.cut));
    assert.equal(hasCuts(), false, `seed ${seed} saw a cut in the first second`);
    while (world.tick < 4 * TICKS_PER_SECOND && !world.result) world.step();
    assert.ok(hasCuts(), `seed ${seed} had no cut by four seconds`);
    assert.equal(world.remaining, base.balls, `seed ${seed} lost a fan before four seconds`);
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
