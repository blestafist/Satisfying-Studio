import { TICKS_PER_SECOND } from '../simulation/clock.ts';

export type VideoPart = {
  index: number;
  /** First frame offset in seconds. */
  start: number;
  /** End offset in seconds (exclusive). */
  end: number;
  frames: number;
  /** Simulation tick at the first frame, used to continue physics across parts. */
  startTick: number;
};

/**
 * Splits a video into `count` equal parts aligned to output frames.
 * Remainder frames go to the first parts; count is clamped to the total frame count.
 */
export function splitParts(duration: number, count: number, fps: number): VideoPart[] {
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('duration must be positive.');
  if (!Number.isFinite(fps) || fps <= 0) throw new RangeError('fps must be positive.');
  if (!Number.isInteger(count) || count < 1) throw new RangeError('count must be a positive integer.');
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const parts = Math.min(count, totalFrames);
  const base = Math.floor(totalFrames / parts);
  const remainder = totalFrames % parts;
  const result: VideoPart[] = [];
  let firstFrame = 0;
  for (let index = 0; index < parts; index++) {
    const frames = base + (index < remainder ? 1 : 0);
    const start = firstFrame / fps;
    result.push({
      index,
      start,
      end: (firstFrame + frames) / fps,
      frames,
      startTick: Math.round(start * TICKS_PER_SECOND),
    });
    firstFrame += frames;
  }
  return result;
}

/** Simulation tick for a part's output frame: local time from zero, or the global timeline when continuing. */
export function frameTick(part: VideoPart, frame: number, fps: number, continueSim: boolean) {
  const local = Math.floor(frame * TICKS_PER_SECOND / fps);
  return continueSim ? part.startTick + local : local;
}
