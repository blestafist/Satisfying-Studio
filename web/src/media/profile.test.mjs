import assert from 'node:assert/strict';
import test from 'node:test';
import { MP4_CODECS, MP4_PROFILE, VIDEO_SIZE_PRESETS, fitFrame, mp4CodecString, videoSizeError } from './profile.ts';

test('allows exact even sizes within the UHD pixel budget', () => {
  for (const size of [...Object.values(VIDEO_SIZE_PRESETS), { width: 3840, height: 2160 }, { width: 2160, height: 3840 }]) {
    assert.equal(videoSizeError(size), null);
  }
  assert.equal(videoSizeError({ width: 721, height: 1280 }), 'even');
  assert.equal(videoSizeError({ width: 3840, height: 2162 }), 'area');
  for (const width of [0, NaN, 720.5, 4000]) assert.equal(videoSizeError({ width, height: 720 }), 'range');
});

test('fits the whole portrait composition without stretching it in wide or tall frames', () => {
  assert.deepEqual(fitFrame(MP4_PROFILE, { width: 1280, height: 720 }), { x: 437.5, y: 0, width: 405, height: 720 });
  assert.deepEqual(fitFrame(MP4_PROFILE, { width: 360, height: 1000 }), { x: 0, y: 180, width: 360, height: 640 });
});

test('retains the verified default codec profiles and raises levels for larger or unusually wide frames', () => {
  for (const codec of ['avc', 'hevc']) assert.equal(mp4CodecString(codec, MP4_PROFILE), MP4_CODECS[codec].fullCodecString);
  assert.equal(mp4CodecString('avc', { width: 3840, height: 16 }), 'avc1.42C028'); // Side limit, not just area.
  assert.equal(mp4CodecString('avc', { width: 1920, height: 1080 }), 'avc1.42C028');
  assert.equal(mp4CodecString('avc', { width: 2560, height: 2160 }), 'avc1.42C033'); // Level 5 throughput is too low.
  assert.equal(mp4CodecString('avc', { width: 3840, height: 2160 }), 'avc1.42C033');
  assert.equal(mp4CodecString('hevc', { width: 3840, height: 2160 }), 'hvc1.1.6.L150.B0');
});
