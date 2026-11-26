export const MP4_PROFILE = {
  width: 720,
  height: 1280,
  fps: 30,
  codec: 'avc1.42C01F', // H.264 Constrained Baseline, level 3.1
  bitrate: 4_000_000,
  minDuration: 1,
  maxDuration: 15,
  mimeType: 'video/mp4',
} as const;
