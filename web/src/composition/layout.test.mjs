import assert from 'node:assert/strict';
import test from 'node:test';
import { splitLayout } from './layout.ts';

test('splits the frame vertically with the video on top and the preset on the bottom', () => {
  assert.deepEqual(splitLayout(720, 1280, 0.5), {
    video: { x: 0, y: 0, width: 720, height: 640 },
    balls: { x: 0, y: 640, width: 720, height: 640 },
  });
  assert.deepEqual(splitLayout(720, 1280, 0), {
    video: { x: 0, y: 0, width: 720, height: 1280 },
    balls: { x: 0, y: 1280, width: 720, height: 0 },
  });
  assert.deepEqual(splitLayout(720, 1280, 1), {
    video: { x: 0, y: 0, width: 720, height: 0 },
    balls: { x: 0, y: 0, width: 720, height: 1280 },
  });
});

test('clamps the share and keeps the two heights summing to the frame height', () => {
  for (const share of [-1, 0.333, 0.777, 2, NaN, Infinity]) {
    const layout = splitLayout(721, 1281, share);
    assert.equal(layout.video.height + layout.balls.height, 1281);
    assert.equal(layout.video.y, 0);
    assert.equal(layout.balls.y, layout.video.height);
    assert.ok(layout.video.height >= 0 && layout.balls.height >= 0);
  }
  assert.equal(splitLayout(720, 1280, -1).video.height, 1280);
  assert.equal(splitLayout(720, 1280, 5).balls.height, 1280);
  assert.equal(splitLayout(720, 1280, NaN).balls.height, 640);
});
