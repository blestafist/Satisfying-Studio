import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { vary } from '../../simulation/variation.ts';
import { physicsSchema } from '../ring-escape/schema.ts';

const ring = presets.find(({ id }) => id === 'ring-escape');
const neon = presets.find(({ id }) => id === 'neon-rings');
const base = defaults(neon.schema);

function recordedBallPositions(run, visual) {
  const centers = [];
  let lastArc;
  let alpha;
  run.draw({
    canvas: { width: 720, height: 1280 },
    save() {}, restore() {}, resetTransform() {}, fillRect() {}, translate() {}, scale() {},
    beginPath() {}, stroke() {}, moveTo() {}, lineTo() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    arc(x, y) { lastArc = [x, y]; },
    set globalAlpha(value) { alpha = value; },
    fill() {
      // Ring Escape fills trail dots first; this configuration shows the ball at full opacity in both scenes.
      if (alpha === 1) centers.push(lastArc);
    },
  }, visual);
  return centers;
}

test('Neon Rings shares the physics schema, trajectory and finish with Ring Escape', () => {
  const mechanics = ({ kind, mode, min, max, step, vary, options }) => ({ kind, mode, min, max, step, vary, choices: options && Object.keys(options) });
  for (const key of Object.keys(physicsSchema)) {
    assert.deepEqual(mechanics(ring.schema[key]), mechanics(neon.schema[key]), key);
  }
  const ringParams = { ...defaults(ring.schema), ...defaults(physicsSchema) };
  for (const seed of [1, 123, 42017]) {
    const a = ring.create(ringParams, seed);
    const b = neon.create(base, seed);
    const changed = { ...base, glow: 100, bloom: 100, glowLayers: 5, chroma: 4, hueSpeed: -90, ballLight: 100 };
    assert.equal(neon.validate(changed), null);
    for (let i = 0; i < 30 * TICKS_PER_SECOND; i++) {
      if (i % 17 === 0 || a.finished) {
        const positions = recordedBallPositions(a, ringParams);
        assert.equal(positions.length, 1);
        assert.deepEqual(recordedBallPositions(b, changed), positions);
      }
      assert.equal(b.tick, a.tick);
      assert.deepEqual(b.status, a.status);
      assert.equal(b.finished, a.finished);
      if (a.finished) break;
      a.step();
      b.step();
    }
    assert.ok(a.finished, `seed ${seed}`);
  }
});

test('visual variation preserves shared physics and can lock a Neon Rings lighting parameter', () => {
  for (let seed = 0; seed < 32; seed++) {
    const next = vary(neon, base, new Set(['glow']), seed, 'visual');
    assert.ok(next);
    assert.equal(next.glow, base.glow);
    assert.equal(next.glowLayers, base.glowLayers);
    for (const key of Object.keys(physicsSchema)) assert.equal(next[key], base[key]);
  }
});
