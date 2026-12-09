import assert from 'node:assert/strict';
import test from 'node:test';
import { TICKS_PER_SECOND } from '../../simulation/clock.ts';
import { defaults } from '../../simulation/preset.ts';
import { presets } from '../../simulation/registry.ts';
import { vary } from '../../simulation/variation.ts';

const ring = presets.find(({ id }) => id === 'ring-escape');
const base = defaults(ring.schema);

function record(run, visual) {
  const centers = [];
  const strokes = [];
  let lastArc;
  let alpha;
  run.draw({
    canvas: { width: 720, height: 1280 },
    save() {}, restore() {}, resetTransform() {}, fillRect() {}, translate() {}, scale() {},
    beginPath() {}, stroke() { strokes.push(this.strokeStyle); }, moveTo() {}, lineTo() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    arc(x, y) { lastArc = [x, y]; },
    set globalAlpha(value) { alpha = value; },
    fill() {
      // Ring Escape fills trail dots first; this configuration shows the ball at full opacity in both scenes.
      if (alpha === 1) centers.push(lastArc);
    },
  }, visual);
  return { centers, strokes };
}

test('switches to neon live in either layout without changing the trajectory, events, or finish', () => {
  assert.equal(presets.some(({ id }) => id === 'neon-rings'), false);
  for (const layout of ['dense', 'spaced']) {
    const classic = { ...base, layout, count: 6, phase: 0, offset: 0, spin: 0, gy: 0, vx: 400, vy: 0 };
    const neon = { ...classic, style: 'neon', neonGlow: 100, bloom: 100, glowLayers: 5, chroma: 4, hueSpeed: -90, ballLight: 100 };
    assert.equal(ring.validate(neon), null);
    const a = ring.create(classic, 42017);
    const b = ring.create(neon, 42017);
    while (a.tick < 2 * TICKS_PER_SECOND) {
      const standard = record(a, classic);
      const switched = record(a, neon);
      assert.equal(standard.centers.length, 1);
      assert.deepEqual(switched.centers, standard.centers);
      assert.deepEqual(record(b, neon), switched);
      if (a.tick === 0) assert.notDeepEqual(switched.strokes, standard.strokes);
      assert.equal(b.tick, a.tick);
      assert.deepEqual(b.status, a.status);
      assert.equal(b.finished, a.finished);
      assert.deepEqual(b.drainEvents(), a.drainEvents());
      if (a.finished) break;
      a.step();
      b.step();
    }
    assert.ok(a.finished, layout);
  }
});

test('variations preserve the selected layout and style, and respect lighting locks', () => {
  const neon = { ...base, layout: 'spaced', style: 'neon' };
  for (let seed = 0; seed < 32; seed++) {
    const next = vary(ring, neon, new Set(['neonGlow']), seed, 'visual');
    assert.ok(next);
    assert.equal(next.style, 'neon');
    assert.equal(next.neonGlow, neon.neonGlow);
    for (const key of Object.keys(base)) if (ring.schema[key].mode === 'reset') assert.equal(next[key], neon[key]);
    assert.equal(vary(ring, neon, new Set(), seed, 'all')?.layout, 'spaced');
  }
});
