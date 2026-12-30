import assert from 'node:assert/strict';
import test from 'node:test';
import { frameTick, splitParts } from './parts.ts';

test('splits a video into equal frame-aligned parts covering the whole duration', () => {
  const whole = splitParts(10, 1, 30);
  assert.deepEqual(whole, [{ index: 0, start: 0, end: 10, frames: 300, startTick: 0 }]);

  const thirds = splitParts(10, 3, 30);
  assert.equal(thirds.length, 3);
  assert.deepEqual(thirds.map((part) => part.frames), [100, 100, 100]);
  assert.equal(thirds.reduce((sum, part) => sum + part.frames, 0), 300);
  for (let i = 0; i < thirds.length; i++) {
    assert.equal(thirds[i].index, i);
    assert.equal(thirds[i].start, (i * 10) / 3);
    assert.equal(thirds[i].end, ((i + 1) * 10) / 3);
    assert.equal(thirds[i].startTick, i * 400); // 120 ticks/s, 30 fps → 4 ticks per frame
    if (i > 0) assert.equal(thirds[i].start, thirds[i - 1].end);
  }
});

test('gives remainder frames to the first parts and clamps the count to available frames', () => {
  // 1.01 s at 30 fps rounds to 30 frames; 4 parts → 8, 8, 7, 7.
  assert.deepEqual(splitParts(1.01, 4, 30).map((part) => part.frames), [8, 8, 7, 7]);
  // 0.05 s at 30 fps is 2 frames, so 5 requested parts become 2 one-frame parts.
  const tiny = splitParts(0.05, 5, 30);
  assert.deepEqual(tiny.map((part) => part.frames), [1, 1]);
  assert.equal(tiny[1].end, 2 / 30);
});

test('frameTick restarts from zero in each part or continues on the global timeline', () => {
  const parts = splitParts(10, 3, 30);
  assert.equal(frameTick(parts[0], 0, 30, false), 0);
  assert.equal(frameTick(parts[0], 100, 30, false), 400);
  assert.equal(frameTick(parts[2], 0, 30, false), 0);
  assert.equal(frameTick(parts[2], 0, 30, true), 800);
  assert.equal(frameTick(parts[2], 5, 30, true), 820);
});

test('rejects non-positive or non-integer inputs', () => {
  for (const args of [[0, 1, 30], [-1, 1, 30], [NaN, 1, 30], [10, 0, 30], [10, 1.5, 30], [10, 1, 0]]) {
    assert.throws(() => splitParts(...args), RangeError);
  }
});
