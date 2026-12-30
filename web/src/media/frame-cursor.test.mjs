import assert from 'node:assert/strict';
import test from 'node:test';
import { FrameCursor } from './frame-cursor.ts';

function source(timestamps, log = []) {
  let closed = false;
  return {
    async *[Symbol.asyncIterator]() {
      try {
        for (const timestamp of timestamps) {
          log.push(['yield', timestamp]);
          yield { timestamp, close: () => log.push(['close', timestamp]) };
        }
      } finally {
        closed = true;
        log.push(['return']);
      }
    },
    get closed() { return closed; },
  };
}

test('FrameCursor returns the visible frame and releases replaced samples', async () => {
  const log = [];
  const cursor = new FrameCursor(source([0, 0.4, 0.8], log));
  assert.equal((await cursor.at(0.1)).timestamp, 0);
  assert.equal((await cursor.at(0.4)).timestamp, 0.4);
  assert.equal((await cursor.at(0.5)).timestamp, 0.4);
  assert.equal((await cursor.at(0.9)).timestamp, 0.8);
  assert.equal((await cursor.at(5)).timestamp, 0.8);
  assert.deepEqual(log.filter(([kind]) => kind === 'close'), [['close', 0], ['close', 0.4]]);
  await cursor.close();
  assert.deepEqual(log.filter(([kind]) => kind === 'close'), [['close', 0], ['close', 0.4], ['close', 0.8]]);
  assert.ok(log.some(([kind]) => kind === 'return'));
});

test('FrameCursor shows the first sample before its timestamp and handles empty sources', async () => {
  const first = new FrameCursor(source([0.5, 1]));
  assert.equal((await first.at(0)).timestamp, 0.5);
  assert.equal((await first.at(0.6)).timestamp, 0.5);
  assert.equal((await first.at(1)).timestamp, 1);
  await first.close();

  const empty = new FrameCursor(source([]));
  assert.equal(await empty.at(0), null);
  await empty.close();
});

test('FrameCursor closes a peeked future sample when closed early', async () => {
  const log = [];
  const cursor = new FrameCursor(source([0, 1, 2], log));
  assert.equal((await cursor.at(0)).timestamp, 0);
  await cursor.close();
  assert.deepEqual(log.filter(([kind]) => kind === 'close'), [['close', 0], ['close', 1]]);
  assert.ok(log.some(([kind]) => kind === 'return'));
});
