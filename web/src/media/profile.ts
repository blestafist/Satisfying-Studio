import { TICKS_PER_SECOND } from '../simulation/clock.ts';
import type { Parameters, Preset } from '../simulation/preset.ts';

export const AUTO_TAIL_SECONDS = 0.5;

export const MP4_CODECS = {
  avc: { label: 'H.264', fullCodecString: 'avc1.42C01F' }, // Constrained Baseline, level 3.1
  hevc: { label: 'H.265', fullCodecString: 'hvc1.1.6.L93.B0' }, // Main, level 3.1
} as const;
export type Mp4Codec = keyof typeof MP4_CODECS;

export const MP4_PROFILE = {
  width: 720,
  height: 1280,
  fps: 30,
  bitrate: 4_000_000,
  minDuration: 1,
  maxDuration: 15,
  mimeType: 'video/mp4',
} as const;

export type FrameSize = { width: number; height: number };
export type VideoProfile = FrameSize & { bitrate: number };

export const VIDEO_BITRATES = { standard: MP4_PROFILE.bitrate, light: 2_000_000 } as const;
export const VIDEO_SIZE_PRESETS = {
  '9:16': { width: MP4_PROFILE.width, height: MP4_PROFILE.height },
  '16:9': { width: MP4_PROFILE.height, height: MP4_PROFILE.width },
  '1:1': { width: 720, height: 720 },
  '4:5': { width: 720, height: 900 },
} as const satisfies Record<string, FrameSize>;
export const MIN_VIDEO_SIDE = 16;
export const MAX_VIDEO_SIDE = 3840;
export const MAX_VIDEO_PIXELS = 3840 * 2160;

export function videoSizeError({ width, height }: FrameSize) {
  if ([width, height].some((side) => !Number.isInteger(side) || side < MIN_VIDEO_SIDE || side > MAX_VIDEO_SIDE)) return 'range';
  if (width % 2 !== 0 || height % 2 !== 0) return 'even';
  if (width * height > MAX_VIDEO_PIXELS) return 'area';
  return null;
}

export function fitFrame(source: FrameSize, target: FrameSize) {
  const scale = Math.min(target.width / source.width, target.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  return { x: (target.width - width) / 2, y: (target.height - height) / 2, width, height };
}

export function mp4CodecString(codec: Mp4Codec, { width, height }: FrameSize) {
  // At 30 fps these levels cover the frame and throughput limits at either bitrate.
  if (codec === 'avc') {
    const w = Math.ceil(width / 16);
    const h = Math.ceil(height / 16);
    const fits = (blocks: number, blocksPerSecond = blocks * MP4_PROFILE.fps) =>
      w * h <= blocks && w * h * MP4_PROFILE.fps <= blocksPerSecond && Math.max(w, h) ** 2 <= 8 * blocks;
    if (fits(3600)) return MP4_CODECS.avc.fullCodecString;
    return `avc1.42C0${fits(8192) ? '28' : fits(22080, 589824) ? '32' : '33'}`;
  }
  const fits = (samples: number) => width * height <= samples && Math.max(width, height) ** 2 <= 8 * samples;
  if (fits(983040)) return MP4_CODECS.hevc.fullCodecString;
  return `hvc1.1.6.L${fits(2228224) ? '120' : '150'}.B0`;
}

export function measureAutoFrames(preset: Preset, params: Parameters, seed: number, fps = MP4_PROFILE.fps) {
  const minFrames = MP4_PROFILE.minDuration * fps;
  const maxFrames = MP4_PROFILE.maxDuration * fps;
  const tailFrames = Math.round(AUTO_TAIL_SECONDS * fps);
  const scene = preset.create({ ...params }, seed);
  for (let frame = 0; frame < maxFrames; frame++) {
    const target = Math.floor(frame * TICKS_PER_SECOND / fps);
    while (scene.tick < target && !scene.finished) scene.step();
    if (scene.finished) {
      const total = frame + 1 + tailFrames;
      return { frames: Math.min(maxFrames, Math.max(minFrames, total)), finished: true, hitLimit: total > maxFrames };
    }
  }
  return { frames: maxFrames, finished: false, hitLimit: true };
}
