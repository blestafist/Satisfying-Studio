import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock, TICKS_PER_SECOND } from './clock.ts';
import { defaults } from './preset.ts';
import { presets } from './registry.ts';
import { parseSeed } from './seed.ts';
import { vary } from './variation.ts';
import { collide, createWorld } from '../presets/ring-escape/physics.ts';
import { fillBackground } from '../media/background.ts';
import { MP4_PROFILE, measureAutoFrames } from '../media/profile.ts';

const [preset] = presets;
const base = defaults(preset.schema);
const straight = { ...base, count: 1, phase: 0, spin: 0, spinProfile: 'uniform', spread: 0, gx: 0, gy: 0, vx: 400, vy: 0, bounce: 1 };

test('fixed steps give the same world at 30, 60 and 120 FPS; reset discards hidden time', () => {
  const snapshots = [30, 60, 120].map((fps) => {
    const world = createWorld(base, 42017);
    const clock = createClock();
    for (let i = 0; i <= fps * 2; i++) clock.frame(i / fps * 1000, 1, world.step);
    assert.equal(world.tick, 2 * TICKS_PER_SECOND);
    clock.reset();
    clock.frame(60_000, 1, world.step);
    assert.equal(world.tick, 2 * TICKS_PER_SECOND);
    clock.frame(120_000, 1, world.step);
    assert.equal(world.tick, 2 * TICKS_PER_SECOND + 8);
    return structuredClone({ balls: world.balls, rings: world.rings });
  });
  assert.deepEqual(snapshots[0], snapshots[1]);
  assert.deepEqual(snapshots[1], snapshots[2]);
  assert.notDeepEqual(createWorld(base, 1).balls, createWorld(base, 2).balls);
  assert.notDeepEqual(createWorld({ ...base, spread: 0, vx: 0, vy: 0 }, 1).balls, createWorld({ ...base, spread: 0, vx: 0, vy: 0 }, 2).balls);
});

test('counts a complete outward traversal once, even when the ring stays active', () => {
  const world = createWorld({ ...straight, outcome: 'keep' }, 17);
  for (let i = 0; i < 60; i++) world.step();
  assert.equal(world.cleared, 1);
  assert.equal(world.finished, true);
  assert.equal(world.rings[0].removedAt, null);
  assert.ok(Math.hypot(world.balls[0].x, world.balls[0].y) > straight.inner + straight.radius + straight.thickness / 2);
  const remove = createWorld(straight, 17);
  for (let i = 0; i < 60; i++) remove.step();
  assert.equal(remove.rings[0].removedAt, remove.tick);
});

test('outer entry is not a pass; the solid band and moving cap bounce from both sides', () => {
  const world = createWorld(straight, 17);
  const ball = world.balls[0];
  Object.assign(ball, { x: 80, y: 0, vx: -400, vy: 0 });
  ball.passages[0] = 2;
  for (let i = 0; i < 14; i++) world.step();
  assert.equal(world.cleared, 0);
  assert.equal(ball.passages[0], 0);
  const ring = { radius: 40, angle: Math.PI, speed: 0 };
  for (const side of [-1, 1]) {
    Object.assign(ball, { x: 40 + 3 * side, y: 0, vx: -100 * side, vy: 0 });
    collide(ball, ring, 0.4, 4, straight);
    assert.ok(ball.vx * side > 0);
    assert.ok(Math.abs(ball.x - 40) >= 4);
  }
  Object.assign(ball, { x: 40, y: 1, vx: 0, vy: 0 });
  collide(ball, { ...ring, angle: -0.4, speed: 1.5 }, 0.4, 4, straight);
  assert.ok(ball.vy > 0);
});

test('maximum-speed microsteps prevent tunneling at minimum thickness', () => {
  const cfg = { ...straight, phase: 180, radius: 3, thickness: 2, cap: 1600, boost: 0 };
  assert.equal(preset.validate(cfg), null);
  const world = createWorld(cfg, 17);
  world.balls[0].vx = cfg.cap;
  world.balls[0].vy = 0;
  for (let i = 0; i < 5; i++) world.step();
  assert.ok(world.balls[0].vx < 0);
  assert.equal(world.cleared, 0);
});

test('accepts touching walls and reserves one unit past the opening for the ball center', () => {
  const cfg = { ...base, count: 9, inner: 106, outer: 170 };
  assert.equal(preset.schema.count.maxFor(base), 31);
  assert.equal(preset.schema.count.maxFor(cfg), cfg.count);
  assert.equal(preset.validate(cfg), null); // Step = wall width = 8; contact radius + margin = 3 + 4 + 1.
  assert.match(preset.validate({ ...cfg, outer: 169 }), /Шарику тесно между кольцами/);
  assert.match(preset.validate({ ...base, count: 32 }), /Шарику тесно между кольцами/);
  assert.equal(preset.schema.count.maxFor({ ...base, radius: 4 }), 25);
  assert.match(preset.validate({ ...base, radius: 4 }), /не больше 25 колец/);
  assert.equal(preset.validate({ ...base, radius: 4, layout: 'spaced' }), null);
});

test('switches between touching and separated walls without changing the ring count or openings', () => {
  for (const settings of [base, { ...base, count: 8, thickness: 2, radius: 8 }]) {
    const dense = createWorld(settings, 42017);
    const spaced = createWorld({ ...settings, layout: 'spaced' }, 42017);
    assert.equal(dense.rings.length, spaced.rings.length);
    for (let i = 1; i < dense.rings.length; i++) {
      assert.equal(dense.rings[i].angle, spaced.rings[i].angle);
      assert.ok(Math.abs(dense.rings[i].radius - dense.rings[i - 1].radius - dense.wallWidth) < 1e-9);
      assert.ok(spaced.rings[i].radius - spaced.rings[i - 1].radius > spaced.wallWidth);
    }
    assert.ok(dense.rings.at(-1).radius <= settings.outer);
    assert.equal(spaced.rings.at(-1).radius, settings.outer);
  }
});

test('clears an open ring and bounces off the next solid wall in tight and spaced layouts', () => {
  const cfg = { ...straight, count: 5, inner: 124, boost: 0 };
  for (const layout of ['dense', 'spaced']) {
    const params = { ...cfg, layout, outer: layout === 'dense' ? 160 : 302 };
    assert.equal(preset.validate(params), null);
    const world = createWorld(params, 17);
    const ball = world.balls[0];
    Object.assign(ball, { vx: params.cap, vy: 0 });
    world.rings[1].angle = Math.PI;
    for (let i = 0; i < 60 && ball.vx > 0; i++) world.step();
    assert.ok(ball.vx < 0, 'second ring still blocks the ball');
    assert.equal(world.cleared, 1);
    assert.ok(world.rings[0].removedAt !== null);
    assert.equal(world.rings[1].cleared, false);
    assert.deepEqual(world.drainEvents(), [{ kind: 'ring-pass', cleared: 1, total: params.count }]);
  }
});

test('reverses remaining ring speeds on odd passes and restores them on even passes', () => {
  const cfg = { ...straight, count: 3, spin: 40, spread: 10, offset: 0, direction: 'reverse' };
  const world = createWorld(cfg, 17);
  const initial = world.rings.map((ring) => ring.speed);
  while (world.cleared === 0 && !world.finished) world.step();
  assert.equal(world.cleared, 1);
  assert.deepEqual(world.rings.map((ring) => ring.speed), initial.map((speed) => -speed));
  while (world.cleared === 1 && !world.finished) world.step();
  assert.equal(world.cleared, 2);
  assert.deepEqual(world.rings.map((ring) => ring.speed), initial);

  const kept = createWorld({ ...cfg, direction: 'same' }, 17);
  while (kept.cleared === 0 && !kept.finished) kept.step();
  assert.deepEqual(kept.rings.map((ring) => ring.speed), initial);
});

test('interpolates ring speeds smoothly from inner to outer via spinDelta', () => {
  const cfg = { ...straight, count: 4, spin: -60, spinDelta: 45, spread: 0 };
  const world = createWorld(cfg, 17);
  const speedsDeg = world.rings.map((ring) => Math.round(ring.speed * 180 / Math.PI));
  assert.deepEqual(speedsDeg, [-60, -45, -30, -15]);

  const single = createWorld({ ...cfg, count: 1 }, 17);
  assert.equal(Math.round(single.rings[0].speed * 180 / Math.PI), -60);

  for (const sign of [1, -1]) {
    const innerFast = createWorld({ ...straight, count: 4, spin: 80 * sign, spinProfile: 'innerFast', spinRatio: 8, spread: 5 }, 17);
    assert.deepEqual(innerFast.rings.map((ring) => Math.round(Math.abs(ring.speed * 180 / Math.PI))), [80, 40, 20, 10]);
    assert.ok(innerFast.rings.every((ring) => Math.sign(ring.speed) === sign));

    const outerFast = createWorld({ ...straight, count: 4, spin: 80 * sign, spinProfile: 'outerFast', spinRatio: 8, spread: 5 }, 17);
    assert.deepEqual(outerFast.rings.map((ring) => Math.round(Math.abs(ring.speed * 180 / Math.PI))), [10, 20, 40, 80]);
    assert.ok(outerFast.rings.every((ring) => Math.sign(ring.speed) === sign));
  }

  const gentle = createWorld({ ...straight, count: 3, spin: 40, spinProfile: 'innerFast', spinRatio: 4, spread: 0 }, 17);
  assert.deepEqual(gentle.rings.map((ring) => Math.round(ring.speed * 180 / Math.PI)), [40, 20, 10]);
});

test('default layouts reveal the spiral and reach the finish across fixed seeds', () => {
  for (const layout of ['dense', 'spaced']) {
    const params = { ...base, layout };
    assert.equal(preset.validate(params), null);
    for (const seed of [42017, 1, 2, 123, 4294967295]) {
      const world = createWorld(params, seed);
      for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) world.step();
      assert.ok(world.cleared > 0 && world.cleared < base.count, `${layout}/${seed} cleared ${world.cleared} rings`);
      while (world.tick < 30 * TICKS_PER_SECOND && !world.finished) world.step();
      assert.ok(world.finished, `${layout}/${seed} did not finish`);
    }
  }
});

test('validation and deterministic randomization preserve locks and live-only scope', () => {
  assert.equal(parseSeed(' 00042 '), 42);
  assert.equal(parseSeed('4294967296'), null);
  assert.ok(preset.validate({ ...base, gap: 15, radius: 17 }));
  assert.ok(preset.validate({ ...base, count: 32, outer: 160 }));
  assert.ok(preset.validate({ ...base, y: 70 }));
  assert.ok(preset.validate({ ...base, spin: Infinity }));
  const locks = new Set(['inner', 'glow']);
  const mixed = vary(preset, base, locks, 19, 'all');
  assert.ok(mixed);
  assert.equal(mixed.inner, base.inner);
  assert.notEqual(mixed.background, base.background);
  assert.notEqual(mixed.ballColor, base.ballColor);
  assert.deepEqual(mixed, vary(preset, base, locks, 19, 'all'));
  for (let s = 0; s < 50; s++) assert.ok(vary(preset, base, new Set(), s, 'all'));
  const visual = vary(preset, base, locks, 19, 'visual');
  assert.ok(visual);
  assert.equal(visual.glow, base.glow);
  for (const key of Object.keys(base)) if (preset.schema[key].mode === 'reset') assert.equal(visual[key], base[key]);
});

test('measureAutoFrames stops 0.5 s after the final escape and clamps within MP4 bounds', () => {
  const auto = measureAutoFrames(preset, base, 42017);
  assert.equal(auto.finished, true);
  assert.equal(auto.hitLimit, false);
  const world = createWorld(base, 42017);
  while (!world.finished) world.step();
  const exitFrame = Math.ceil(world.tick * MP4_PROFILE.fps / TICKS_PER_SECOND);
  assert.equal(auto.frames, exitFrame + 1 + 15);

  const fast = measureAutoFrames(preset, straight, 17);
  assert.equal(fast.finished, true);
  assert.equal(fast.frames, MP4_PROFILE.minDuration * MP4_PROFILE.fps);

  const stuck = measureAutoFrames(preset, { ...straight, vx: 0, vy: 0 }, 17);
  assert.equal(stuck.finished, false);
  assert.equal(stuck.hitLimit, true);
  assert.equal(stuck.frames, MP4_PROFILE.maxDuration * MP4_PROFILE.fps);
});

test('ring-escape world emits deterministic ring-pass events via drainEvents', () => {
  const threeStraight = { ...straight, count: 3, offset: 0 };
  for (const outcome of ['remove', 'keep']) {
    const world = createWorld({ ...threeStraight, outcome }, 17);
    assert.deepEqual(world.drainEvents(), []);

    const cleared = [];
    for (let i = 0; i < 6 * TICKS_PER_SECOND && !world.finished; i++) {
      world.step();
      cleared.push(...world.drainEvents());
    }
    assert.equal(cleared.length, threeStraight.count);
    assert.deepEqual(cleared, [
      { kind: 'ring-pass', cleared: 1, total: 3 },
      { kind: 'ring-pass', cleared: 2, total: 3 },
      { kind: 'ring-pass', cleared: 3, total: 3 },
    ]);
    assert.deepEqual(world.drainEvents(), []);
  }

  const idle = createWorld({ ...straight, vx: 0, vy: 0 }, 17);
  idle.step();
  assert.deepEqual(idle.drainEvents(), []);
});

test('dynamic field visibility hides inactive controls across presets', () => {
  const isShown = (p, values, key) => !p.schema[key].visible || p.schema[key].visible(values);
  const byId = (id) => presets.find((item) => item.id === id);

  {
    const p = byId('ring-escape');
    const d = { ...defaults(p.schema), spinProfile: 'uniform' };
    assert.equal(isShown(p, d, 'spinRatio'), false);
    assert.equal(isShown(p, d, 'spread'), true);
    assert.equal(isShown(p, { ...d, spinProfile: 'innerFast' }, 'spinRatio'), true);
    assert.equal(isShown(p, { ...d, spinProfile: 'innerFast' }, 'spread'), false);
    assert.equal(isShown(p, { ...d, count: 1 }, 'offset'), false);
    assert.equal(isShown(p, { ...d, count: 1 }, 'spinProfile'), false);
    assert.equal(isShown(p, { ...d, count: 1 }, 'direction'), false);
    assert.equal(isShown(p, { ...d, spin: 0 }, 'spinProfile'), false);
    assert.equal(isShown(p, { ...d, spin: 0, spinDelta: 0, spread: 0 }, 'direction'), false);
    assert.equal(isShown(p, d, 'neonGlow'), false);
    const neon = { ...d, style: 'neon' };
    assert.equal(isShown(p, neon, 'neonGlow'), true);
    assert.equal(isShown(p, neon, 'palette'), false);
    assert.equal(isShown(p, { ...neon, bloom: 0 }, 'glowLayers'), false);
    assert.equal(isShown(p, { ...neon, neonGlow: 0, bloom: 0 }, 'glowRadius'), false);
    assert.equal(isShown(p, { ...neon, trail: 0 }, 'trailOpacity'), false);
  }

  const mult = byId('ball-multiplier');
  const multBase = defaults(mult.schema);
  for (const key of ['arcInner', 'arcStep', 'thickness', 'gap', 'spin', 'direction']) {
    assert.equal(isShown(mult, { ...multBase, arcs: 0 }, key), false);
  }
  assert.equal(isShown(mult, { ...multBase, triggers: 2 }, 'action2'), true);
  assert.equal(isShown(mult, { ...multBase, triggers: 2 }, 'action3'), false);

  const fans = byId('particle-fans');
  const fansBase = defaults(fans.schema);
  assert.equal(isShown(fans, { ...fansBase, threads: 1 }, 'anchorSpread'), false);
  assert.equal(isShown(fans, { ...fansBase, sparks: 0 }, 'sparkLife'), false);

  const rainbow = byId('rainbow-destruction');
  const rainbowBase = defaults(rainbow.schema);
  assert.equal(isShown(rainbow, { ...rainbowBase, shape: 'circle' }, 'fieldRadius'), true);
  assert.equal(isShown(rainbow, { ...rainbowBase, shape: 'circle' }, 'fieldWidth'), false);
  assert.equal(isShown(rainbow, { ...rainbowBase, shape: 'rect' }, 'fieldRadius'), false);
  assert.equal(isShown(rainbow, { ...rainbowBase, shape: 'rect' }, 'fieldHeight'), true);
  assert.equal(isShown(rainbow, { ...rainbowBase, colorMode: 'checker' }, 'reverse'), false);

  const erosion = byId('ring-erosion');
  const erosionBase = defaults(erosion.schema);
  assert.equal(isShown(erosion, { ...erosionBase, regen: 'none' }, 'regenDelay'), false);
  assert.equal(isShown(erosion, { ...erosionBase, regen: 'none' }, 'regenRate'), false);
  assert.equal(isShown(erosion, { ...erosionBase, regen: 'delay' }, 'regenDelay'), true);
  assert.equal(isShown(erosion, { ...erosionBase, regen: 'delay' }, 'regenRate'), false);
  assert.equal(isShown(erosion, { ...erosionBase, regen: 'gradual' }, 'regenRate'), true);
  assert.equal(isShown(erosion, { ...erosionBase, spin: 0 }, 'direction'), false);

  const traps = byId('rotating-traps');
  const trapsBase = defaults(traps.schema);
  assert.equal(isShown(traps, { ...trapsBase, orbit: 0 }, 'orbitSpeed'), false);
  assert.equal(isShown(traps, { ...trapsBase, pulse: 0 }, 'pulseRate'), false);
  assert.equal(isShown(traps, { ...trapsBase, spin: 0 }, 'spinMode'), false);
  assert.equal(isShown(traps, { ...trapsBase, spin: 0 }, 'direction'), false);
});

test('fillBackground draws fallback color, cover-cropped image and dimming overlay', () => {
  const ops = [];
  const ctx = {
    fillStyle: '',
    fillRect: (...args) => ops.push(['fillRect', ctx.fillStyle, ...args]),
    drawImage: (...args) => ops.push(['drawImage', ...args]),
  };

  fillBackground(ctx, 720, 1280, '#100a23', null);
  assert.deepEqual(ops, [['fillRect', '#100a23', 0, 0, 720, 1280]]);

  ops.length = 0;
  const landscape = { name: 'bg.jpg', source: 'bmp', width: 1920, height: 1080, dim: 0.25 };
  fillBackground(ctx, 720, 1280, '#100a23', landscape);
  assert.equal(ops[0][0], 'fillRect');
  assert.equal(ops[1][0], 'drawImage');
  assert.equal(Math.round(ops[1][4]), Math.round(1920 * (1280 / 1080)));
  assert.equal(Math.round(ops[1][5]), 1280);
  assert.equal(Math.round(ops[1][3]), 0);
  assert.deepEqual(ops[2], ['fillRect', 'rgba(0, 0, 0, 0.25)', 0, 0, 720, 1280]);

  ops.length = 0;
  const portrait = { name: 'tall.png', source: 'bmp', width: 1000, height: 2000, dim: 0 };
  fillBackground(ctx, 720, 1280, '#000000', portrait);
  assert.equal(ops.length, 2);
  assert.equal(Math.round(ops[1][4]), 720);
  assert.equal(Math.round(ops[1][5]), 1440);
  assert.equal(Math.round(ops[1][2]), 0);
  assert.equal(Math.round(ops[1][3]), -80);
});
