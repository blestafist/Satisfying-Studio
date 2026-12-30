import assert from 'node:assert/strict';
import test from 'node:test';
import { coverRect, paintCover } from './composite.ts';

test('coverRect fills the region and crops evenly for portrait, landscape and matching sources', () => {
  const rect = { x: 0, y: 0, width: 720, height: 640 };
  assert.deepEqual(coverRect(rect, 720, 1280), { x: 0, y: -320, width: 720, height: 1280 });
  const wide = coverRect(rect, 1920, 1080);
  assert.equal(wide.height, 640);
  assert.equal(wide.width, (1920 / 1080) * 640);
  assert.equal(wide.x, (720 - wide.width) / 2);
  assert.equal(wide.y, 0);
  assert.deepEqual(coverRect({ x: 0, y: 640, width: 720, height: 640 }, 720, 720), { x: 0, y: 600, width: 720, height: 720 });
});

test('paintCover clips to the region, scales to cover and skips empty source sizes', () => {
  const calls = [];
  const ctx = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    beginPath: () => calls.push('beginPath'),
    rect: (...args) => calls.push(['rect', ...args]),
    clip: () => calls.push('clip'),
  };
  paintCover(ctx, { x: 0, y: 0, width: 720, height: 640 }, 1920, 1080, (...args) => calls.push(['draw', ...args.slice(1)]));
  assert.deepEqual(calls[0], 'save');
  assert.deepEqual(calls[2], ['rect', 0, 0, 720, 640]);
  assert.deepEqual(calls[3], 'clip');
  assert.equal(calls[4][0], 'draw');
  assert.equal(calls[4][1], (720 - (1920 / 1080) * 640) / 2);
  assert.equal(calls[4][2], 0);
  assert.equal(calls[4][3], (1920 / 1080) * 640);
  assert.equal(calls[4][4], 640);
  assert.equal(calls.at(-1), 'restore');

  const empty = [];
  paintCover({ save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} }, { x: 0, y: 0, width: 10, height: 10 }, 0, 0, () => empty.push('drawn'));
  assert.deepEqual(empty, []);
});
