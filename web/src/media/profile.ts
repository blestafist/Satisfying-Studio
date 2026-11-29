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
